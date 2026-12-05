import bank from '../../../shared/questions_shoulder.json';
import rules from '../../../shared/gate_rules.json';
import { SafetyAnswer as Answer, Bank, bankFor, BANKS, CONTENT_VERSION, evaluate, isValidAnswer, isValidAnswerFor, Question, GateOutput, unsupportedRegionOutput } from '../gate/evaluate';
import { gateRegion, LEGACY_REGION, regionName } from '../gate/region';
import { releaseHold } from '../description/holds';
import { REGIONS, type RegionKey } from '../regions/registry';
import { SavedContext, uploadContext, UploadContext } from './syncContext';
import type { PainTrace } from '../trace/state';

type Bind = string | number | null;
export interface SqlConnection {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: Bind[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: Bind[]): Promise<T[]>;
  getFirstAsync<T>(sql: string, ...params: Bind[]): Promise<T | null>;
}
export interface SqlDatabase extends SqlConnection {
  withExclusiveTransactionAsync(task: (tx: SqlConnection) => Promise<void>): Promise<void>;
}
export interface QueueItem { id: number; intake_id: string; payload: string; attempts: number }
export interface CheckInRecord {
  checkInId: string;
  /** Who raised it: the phone's own gate on the check-in answers, or the server's reply. */
  from: 'phone' | 'server';
  verdict: 'RED_FLAG' | 'CLARIFY';
  level: GateOutput['level'];
  firedRules: GateOutput['firedRules'];
  answers: Answer[];
}
export interface SyncEvent {
  idempotencyKey: string;
  intakeId: string;
  contentVersion: string;
  answer: Answer;
  /** The registry key of the bank this intake is judged under. Sent on every non-shoulder event; absent means the shoulder. */
  region?: string;
}
export type OrderedSyncEvent = (SyncEvent & { kind: 'answer' }) | {
  kind: 'context'; idempotencyKey: string; intakeId: string; contentVersion: string; region?: string;
  context: UploadContext & { recordedAt: string };
};

/**
 * Regions the SERVER can take: the ones with a safety bank there (POST /sync/* answers 422 REGION_UNSUPPORTED for any other). Each event
 * of a non-shoulder intake carries `region`, and the server fixes the region on the first event of an intake. A test keeps this list equal
 * to the phone's own banks and to the server's bank files, so a region is never half-added. This is about uploading only: it does NOT
 * enable a region in the app (that is the registry's `enabled` flag).
 */
export const SYNCABLE_REGIONS: readonly string[] = ['shoulder', 'knee', 'lumbar', 'ankle', 'neck', 'hip', 'elbow', 'wrist',
  'chest', 'abdomen', 'calf', 'forearm', 'head'];
export const REGION_NOT_SYNCABLE_MESSAGE =
  'This assessment is for a body region the server cannot take yet. Your answers are saved on this phone and nothing was uploaded.';
export const UNRECOGNISED_REGION_MESSAGE =
  'This assessment\'s body region is not recognised, so it was not uploaded. Your answers are saved on this phone.';

/** The evidence in a context snapshot: everything uploaded except the phone's own gate summary. */
function evidenceOf(snapshot: string | null): string | null {
  if (snapshot === null) return null;
  const evidence = JSON.parse(snapshot) as Record<string, unknown>;
  delete evidence.clientGate;
  return JSON.stringify(evidence);
}

/** What the app bundles for a region, in the form it is cached: the shoulder keeps its original files, every other bank is its own. */
function bundled(region: string): { version: string; questionsJson: string; rulesJson: string; questions: Question[] } | null {
  if (region === LEGACY_REGION) {
    return { version: CONTENT_VERSION, questionsJson: JSON.stringify(bank), rulesJson: JSON.stringify(rules),
      questions: bank.questions as unknown as Question[] };
  }
  const b: Bank | null = bankFor(region);
  if (!b) return null;
  return { version: b.contentVersion, questionsJson: JSON.stringify({ contentVersion: b.contentVersion, questions: b.questions }),
    rulesJson: JSON.stringify({ levels: b.thresholds, rules: b.rules }), questions: b.questions };
}

/** The content version an intake of this region must have: the shoulder's (old rows too), or its own bank's. Null: no bank. */
const expectedVersion = (region: string | null): string | null => (region === null || region === LEGACY_REGION ? CONTENT_VERSION
  : bankFor(region)?.contentVersion ?? null);

export class IntakeStore {
  private syncing = false;
  constructor(private readonly db: SqlDatabase) {}

  async initialize() {
    await this.db.execAsync(`PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS intake_sessions (
        id TEXT PRIMARY KEY, content_version TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')), region TEXT);
      CREATE TABLE IF NOT EXISTS intake_answers (
        intake_id TEXT NOT NULL, question_id TEXT NOT NULL, type TEXT NOT NULL,
        state TEXT NOT NULL CHECK(state IN ('answered','unknown')),
        value_json TEXT NOT NULL, clarified INTEGER NOT NULL CHECK(clarified IN (0,1)),
        PRIMARY KEY(intake_id, question_id));
      CREATE TABLE IF NOT EXISTS intake_outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT, intake_id TEXT NOT NULL,
        payload TEXT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS intake_content (
        version TEXT PRIMARY KEY, questions_json TEXT NOT NULL, rules_json TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS intake_context (
        intake_id TEXT PRIMARY KEY, payload TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS intake_sync_state (
        intake_id TEXT PRIMARY KEY, identity TEXT, last_context TEXT);
      CREATE TABLE IF NOT EXISTS intake_finished (intake_id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS intake_server_started (intake_id TEXT PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS intake_event_history (
        id INTEGER PRIMARY KEY, intake_id TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE TRIGGER IF NOT EXISTS intake_history_no_update BEFORE UPDATE ON intake_event_history
        BEGIN SELECT RAISE(ABORT, 'intake history is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS intake_history_no_delete BEFORE DELETE ON intake_event_history
        BEGIN SELECT RAISE(ABORT, 'intake history is append-only'); END;
      CREATE TABLE IF NOT EXISTS intake_checkin_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT, intake_id TEXT NOT NULL, payload TEXT NOT NULL);
      CREATE TRIGGER IF NOT EXISTS intake_checkin_no_update BEFORE UPDATE ON intake_checkin_log
        BEGIN SELECT RAISE(ABORT, 'check-in log is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS intake_checkin_no_delete BEFORE DELETE ON intake_checkin_log
        BEGIN SELECT RAISE(ABORT, 'check-in log is append-only'); END;
      CREATE TABLE IF NOT EXISTS intake_typed_holds (
        id INTEGER PRIMARY KEY AUTOINCREMENT, intake_id TEXT NOT NULL, question_id TEXT NOT NULL,
        after_event INTEGER NOT NULL, text_hash TEXT NOT NULL, text_length INTEGER NOT NULL);
      CREATE TRIGGER IF NOT EXISTS intake_typed_holds_no_update BEFORE UPDATE ON intake_typed_holds
        BEGIN SELECT RAISE(ABORT, 'typed hold log is append-only'); END;
      CREATE TRIGGER IF NOT EXISTS intake_typed_holds_no_delete BEFORE DELETE ON intake_typed_holds
        BEGIN SELECT RAISE(ABORT, 'typed hold log is append-only'); END;`);
    // A database created before the region column existed: add it (old rows keep NULL and fall back as before).
    const columns = await this.db.getAllAsync<{ name: string }>('PRAGMA table_info(intake_sessions)');
    if (!columns.some((c) => c.name === 'region')) await this.db.execAsync('ALTER TABLE intake_sessions ADD COLUMN region TEXT');
    // Bundle is the only trusted content source until signed remote updates exist.
    for (const region of Object.keys(BANKS)) {
      const content = bundled(region)!;
      await this.db.runAsync('INSERT OR REPLACE INTO intake_content VALUES (?, ?, ?)', content.version, content.questionsJson, content.rulesJson);
    }
  }

  /** The cached questions of a region (default: the shoulder), checked against what the app bundles. No bank: an error. */
  async cachedQuestions(region: string = LEGACY_REGION): Promise<Question[]> {
    const content = bundled(region);
    if (!content) throw new Error('No safety questions for this region. Clinical review required.');
    const row = await this.db.getFirstAsync<{ questions_json: string; rules_json: string }>(
      'SELECT questions_json, rules_json FROM intake_content WHERE version = ?', content.version);
    if (!row || row.questions_json !== content.questionsJson || row.rules_json !== content.rulesJson) {
      throw new Error('Safety content is unavailable. Please restart the app.');
    }
    return (JSON.parse(row.questions_json) as { questions: unknown }).questions as Question[];
  }

  /**
   * A new intake. `region` is the region it is judged under and is stored on the intake itself, so losing its saved context can
   * never change the bank it is judged by. Only rows created before this column existed (region NULL) fall back to the saved
   * context and then to the shoulder.
   */
  async createIntake(id: string, region?: string) {
    if (!id.trim()) throw new Error('Intake ID is required.');
    await this.db.withExclusiveTransactionAsync(async (tx) => {
      // an unregistered region has no version of its own: it keeps the shoulder's marker and fails closed everywhere else
      await tx.runAsync('INSERT INTO intake_sessions (id, content_version, region) VALUES (?, ?, ?)', id,
        (region === undefined ? CONTENT_VERSION : expectedVersion(region)) ?? CONTENT_VERSION, region ?? null);
      // Only newly created intakes have a provable ordered history. Do not
      // invent ordering for old answer-only queues during schema migration.
      await tx.runAsync('INSERT INTO intake_sync_state (intake_id) VALUES (?)', id);
    });
    return id;
  }

  /** The newest intake whose content version is the one its own region requires (an old-version intake is never resumed). */
  async latestIntake(): Promise<string | null> {
    const rows = await this.db.getAllAsync<{ id: string; content_version: string; region: string | null }>(
      'SELECT id, content_version, region FROM intake_sessions ORDER BY rowid DESC');
    return rows.find((r) => expectedVersion(r.region) === r.content_version)?.id ?? null;
  }

  /**
   * The newest intake that can actually be resumed: its content version is its own region's, AND its region is enabled in the app.
   * An intake of a region that is not enabled stays on the phone (it is never deleted) but is skipped here, so it cannot block
   * resuming an older shoulder intake behind it. A row with no region recorded is a shoulder intake from before the column existed.
   */
  async latestResumableIntake(): Promise<string | null> {
    const rows = await this.db.getAllAsync<{ id: string; content_version: string; region: string | null }>(
      'SELECT id, content_version, region FROM intake_sessions ORDER BY rowid DESC');
    const enabled = (region: string | null) => {
      const key = region ?? LEGACY_REGION;
      return Object.prototype.hasOwnProperty.call(REGIONS, key) && REGIONS[key as RegionKey].enabled === true;
    };
    return rows.find((r) => expectedVersion(r.region) === r.content_version && enabled(r.region))?.id ?? null;
  }

  async saveContext(intakeId: string, context: SavedContext, gate?: GateOutput) {
    await this.db.withExclusiveTransactionAsync(async (tx) => {
      const version = await this.checkIntake(tx, intakeId);
      await this.writeContext(tx, intakeId, context, version, gate);
    });
  }

  private async writeContext(tx: SqlConnection, id: string, context: SavedContext, version: string, gate?: GateOutput, clearTrace = false) {
    const previousLocal = await tx.getFirstAsync<{ payload: string }>('SELECT payload FROM intake_context WHERE intake_id = ?', id);
    const previousTrace = previousLocal ? (JSON.parse(previousLocal.payload) as { painTrace?: PainTrace }).painTrace : undefined;
    const preserved = !clearTrace && context.painTrace === undefined && previousTrace ? { ...context, painTrace: previousTrace } : context;
    const snapshot = JSON.stringify(uploadContext(preserved, gate));
    const sync = await tx.getFirstAsync<{ last_context: string | null }>(
      'SELECT last_context FROM intake_sync_state WHERE intake_id = ?', id);
    await tx.runAsync('INSERT OR REPLACE INTO intake_context VALUES (?, ?)', id, JSON.stringify(preserved));
    if (sync && sync.last_context !== snapshot) {
      // new evidence: the assessment is being worked on again. A change of the gate summary alone is not new evidence.
      if (evidenceOf(sync.last_context) !== evidenceOf(snapshot)) await this.reopen(tx, id);
      await this.enqueue(tx, id,
        JSON.stringify({ contentVersion: version, kind: 'context',
          context: { ...JSON.parse(snapshot), recordedAt: new Date().toISOString() } }));
      await tx.runAsync('UPDATE intake_sync_state SET last_context = ? WHERE intake_id = ?', snapshot, id);
    }
  }

  /** Persist and queue the patient-confirmed trace as doctor-only context. It never enters the gate input. */
  async savePainTrace(intakeId: string, painTrace: PainTrace) {
    await this.db.withExclusiveTransactionAsync(async (tx) => {
      const version = await this.checkIntake(tx, intakeId);
      const row = await tx.getFirstAsync<{ payload: string }>('SELECT payload FROM intake_context WHERE intake_id = ?', intakeId);
      if (!row) throw new Error('The assessment context is missing. The trace was not saved.');
      const context = JSON.parse(row.payload) as SavedContext;
      await this.reopen(tx, intakeId);
      await this.writeContext(tx, intakeId, { ...context, painTrace }, version);
    });
  }

  /** Remove a previous optional trace if the patient changes the one/multiple-muscle choice. */
  async clearPainTrace(intakeId: string) {
    await this.db.withExclusiveTransactionAsync(async (tx) => {
      const version = await this.checkIntake(tx, intakeId);
      const row = await tx.getFirstAsync<{ payload: string }>('SELECT payload FROM intake_context WHERE intake_id = ?', intakeId);
      if (!row) return;
      const { painTrace: _discarded, ...context } = JSON.parse(row.payload) as SavedContext;
      await this.reopen(tx, intakeId);
      await this.writeContext(tx, intakeId, context, version, undefined, true);
    });
  }

  private async enqueue(tx: SqlConnection, id: string, payload: string) {
    await tx.runAsync('INSERT INTO intake_outbox (intake_id, payload) VALUES (?, ?)', id, payload);
    const row = await tx.getFirstAsync<{ id: number }>('SELECT last_insert_rowid() AS id');
    if (!row) throw new Error('Could not record saved event.');
    await tx.runAsync('INSERT INTO intake_event_history VALUES (?, ?, ?)', row.id, id, payload);
  }

  /**
   * "Finished" means the patient reached an end screen and nothing has changed since. It is stored apart from the upload queue: an
   * empty queue only means that everything saved SO FAR was sent. A saved safety answer or new evidence makes it unfinished again.
   * An intake that does not exist is never marked.
   */
  async markFinished(intakeId: string) {
    await this.db.runAsync('INSERT OR IGNORE INTO intake_finished SELECT id FROM intake_sessions WHERE id = ?', intakeId);
  }

  async isFinished(intakeId: string): Promise<boolean> {
    return !!(await this.db.getFirstAsync<{ intake_id: string }>('SELECT intake_id FROM intake_finished WHERE intake_id = ?', intakeId));
  }

  private async reopen(tx: SqlConnection, id: string) {
    await tx.runAsync('DELETE FROM intake_finished WHERE intake_id = ?', id);
  }

  /**
   * A check-in stop and what fired it, in the append-only check-in log. It is not an answer of the assessment and is not queued for
   * upload (the check-in has its own route). The assessment need not be saved on this phone: My Care can list one from the server.
   */
  async logCheckInStop(intakeId: string, record: CheckInRecord) {
    if (!intakeId.trim()) throw new Error('Intake ID is required.');
    await this.db.runAsync('INSERT INTO intake_checkin_log (intake_id, payload) VALUES (?, ?)', intakeId,
      JSON.stringify({ ...record, recordedAt: new Date().toISOString() }));
  }

  async checkInLog() {
    return this.db.getAllAsync<{ id: number; intake_id: string; payload: string }>('SELECT * FROM intake_checkin_log ORDER BY id');
  }

  /**
   * A danger phrase in typed words: which fixed questions it opened, with the length and a hash of the words, never the words.
   * `after_event` is the newest saved event at that moment: only an answer saved later releases the hold.
   */
  async logTypedHold(intakeId: string, questionIds: readonly string[], textHash: string, textLength: number) {
    await this.db.withExclusiveTransactionAsync(async (tx) => {
      const last = await tx.getFirstAsync<{ id: number | null }>('SELECT MAX(id) AS id FROM intake_event_history WHERE intake_id = ?', intakeId);
      for (const questionId of questionIds) {
        await tx.runAsync('INSERT INTO intake_typed_holds (intake_id, question_id, after_event, text_hash, text_length) VALUES (?, ?, ?, ?, ?)',
          intakeId, questionId, last?.id ?? 0, textHash, textLength);
      }
    });
  }

  /** The holds still open: no answer to that question has been saved since. A row with no question is never released. */
  async openTypedHolds(): Promise<{ intakeId: string; questionId: string }[]> {
    const rows = await this.db.getAllAsync<{ intake_id: string; question_id: string; after_event: number }>(
      'SELECT intake_id, question_id, after_event FROM intake_typed_holds ORDER BY id');
    const open: { intakeId: string; questionId: string }[] = [];
    for (const row of rows) {
      const later = row.question_id === '' ? [] : await this.db.getAllAsync<{ payload: string }>(
        'SELECT payload FROM intake_event_history WHERE intake_id = ? AND id > ? ORDER BY id', row.intake_id, row.after_event);
      const answered = later.some((e) => {
        try { return (JSON.parse(e.payload) as { answer?: { questionId?: unknown } }).answer?.questionId === row.question_id; } catch { return false; }
      });
      if (!answered) open.push({ intakeId: row.intake_id, questionId: row.question_id });
    }
    return open;
  }

  async history(intakeId: string) {
    return this.db.getAllAsync<{ id: number; intake_id: string; payload: string }>(
      'SELECT * FROM intake_event_history WHERE intake_id = ? ORDER BY id', intakeId);
  }

  async context(intakeId: string): Promise<unknown> {
    await this.checkIntake(this.db, intakeId);
    const row = await this.db.getFirstAsync<{ payload: string }>('SELECT payload FROM intake_context WHERE intake_id = ?', intakeId);
    if (!row) throw new Error('No resumable app context for this intake.');
    return JSON.parse(row.payload);
  }

  /** The intake's content version, if it is the one its region requires. Otherwise an error: never judge old or foreign content. */
  private async checkIntake(db: SqlConnection, id: string): Promise<string> {
    const row = await db.getFirstAsync<{ content_version: string; region: string | null }>(
      'SELECT content_version, region FROM intake_sessions WHERE id = ?', id);
    if (!row || expectedVersion(row.region) !== row.content_version) throw new Error('Start a new intake for this safety content version.');
    return row.content_version;
  }

  /**
   * The region this intake is judged under, from its saved context: the recorded region's name, or the shoulder when
   * nothing was recorded (a legacy shoulder-only intake). An unreadable context is not a registered region, so it fails closed.
   */
  async region(intakeId: string): Promise<string> {
    const stored = (await this.db.getFirstAsync<{ region: string | null }>('SELECT region FROM intake_sessions WHERE id = ?', intakeId))?.region ?? null;
    const row = await this.db.getFirstAsync<{ payload: string }>('SELECT payload FROM intake_context WHERE intake_id = ?', intakeId);
    let fromContext: string | null = null;
    if (row) {
      try {
        fromContext = regionName((JSON.parse(row.payload) as { selection?: { regionId?: unknown } | null }).selection?.regionId);  // null: names none
      } catch { return ''; }                                  // an unreadable context is not a registered region: fail closed
    }
    // The region stored when the intake was created is authoritative. A saved context that names another region contradicts it:
    // fail closed rather than pick one. A context that is missing is fine: that is exactly the case this protects.
    if (stored !== null) return fromContext !== null && fromContext !== stored ? '' : stored;
    return fromContext ?? gateRegion(null);                    // an old row: the saved context, then the shoulder
  }

  /** The region stored on the intake when it was created, or null for an old row. */
  /** The server holds this intake as started early (SD-6), so it must be finalized at the end. Kept across restarts. */
  async markServerStarted(intakeId: string) {
    await this.db.runAsync('INSERT OR IGNORE INTO intake_server_started SELECT id FROM intake_sessions WHERE id = ?', intakeId);
  }

  async serverStarted(intakeId: string): Promise<boolean> {
    return !!(await this.db.getFirstAsync<{ intake_id: string }>('SELECT intake_id FROM intake_server_started WHERE intake_id = ?', intakeId));
  }

  /** The content version this intake was created under (early upload's `start`). Throws like every read of an outdated intake. */
  async contentVersion(intakeId: string): Promise<string> {
    return this.checkIntake(this.db, intakeId);
  }

  /**
   * The idempotency key of the newest context snapshot this phone made for the intake (`${intakeId}:${eventId}`, as syncOrdered sends
   * it), or null if it made none. Early upload's `finalize` sends it so the server can check it holds the same last snapshot.
   */
  async lastContextKey(intakeId: string): Promise<string | null> {
    const rows = await this.db.getAllAsync<{ id: number; payload: string }>(
      'SELECT id, payload FROM intake_event_history WHERE intake_id = ? ORDER BY id DESC', intakeId);
    for (const row of rows) {
      try { if (JSON.parse(row.payload).kind === 'context') return `${intakeId}:${row.id}`; } catch { /* not a context event */ }
    }
    return null;
  }

  async storedRegion(intakeId: string): Promise<string | null> {
    return (await this.db.getFirstAsync<{ region: string | null }>('SELECT region FROM intake_sessions WHERE id = ?', intakeId))?.region ?? null;
  }

  async saveAnswer(intakeId: string, answer: Answer, context?: SavedContext) {
    const stored = await this.storedRegion(intakeId);
    const named = context ? gateRegion(context.selection?.regionId) : null;
    if (stored !== null && named !== null && named !== stored) throw new Error('This assessment belongs to a different body region. Start a new assessment.');
    const bank = bankFor(stored ?? named ?? await this.region(intakeId));
    if (!bank || !isValidAnswerFor(answer, bank)) throw new Error('Invalid answer. Nothing was saved.');
    await this.db.withExclusiveTransactionAsync(async (tx) => {
      const version = await this.checkIntake(tx, intakeId);
      await this.reopen(tx, intakeId);
      // Evidence and its reviewing answer are enqueued in the SAME transaction.
      if (context) await this.writeContext(tx, intakeId, context, version);
      await tx.runAsync(`INSERT INTO intake_answers VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(intake_id, question_id) DO UPDATE SET type=excluded.type,
        state=excluded.state, value_json=excluded.value_json, clarified=excluded.clarified`,
      intakeId, answer.questionId, answer.type, answer.state, JSON.stringify(answer.value), answer.clarificationAttempted ? 1 : 0);
      await this.enqueue(tx, intakeId,
        JSON.stringify({ contentVersion: version, answer, recordedAt: new Date().toISOString() }));
    });
    // an answer to a held question has been saved (a tap: a question the app fills in by itself is never held)
    releaseHold(intakeId, answer.questionId);
    return this.savedGate(intakeId);
  }

  /** The saved answers, checked against the bank of the intake's region (or the region given). No bank: an error, never a guess. */
  async answers(intakeId: string, ...rest: [region?: unknown]): Promise<Answer[]> {
    await this.checkIntake(this.db, intakeId);
    const bank = bankFor(rest.length ? rest[0] : await this.region(intakeId));
    if (!bank) throw new Error('No safety questions for this region. Clinical review required.');
    const rows = await this.db.getAllAsync<{
      question_id: string; type: Answer['type']; state: Answer['state']; value_json: string; clarified: number;
    }>('SELECT * FROM intake_answers WHERE intake_id = ? ORDER BY rowid', intakeId);
    const answers = rows.map((r) => ({ questionId: r.question_id, type: r.type,
      state: r.state, value: JSON.parse(r.value_json), clarificationAttempted: r.clarified === 1 }));
    if (!answers.every((a) => isValidAnswerFor(a, bank))) throw new Error('Saved safety answers are invalid. Clinical review required.');
    return answers;
  }

  /** The gate for the saved answers, under the intake's region (or the region given). A region with no bank fails closed. */
  async savedGate(intakeId: string, ...rest: [region?: unknown]) {
    const region = rest.length ? rest[0] : await this.region(intakeId);
    const bank = bankFor(region);
    if (!bank) return unsupportedRegionOutput();
    await this.cachedQuestions(bank.region);               // the bundled content of THIS region must match what is cached
    return evaluate(await this.answers(intakeId, region), bank);
  }

  async pending(intakeId?: string): Promise<QueueItem[]> {
    return intakeId === undefined ? this.db.getAllAsync<QueueItem>('SELECT * FROM intake_outbox ORDER BY id')
      : this.db.getAllAsync<QueueItem>('SELECT * FROM intake_outbox WHERE intake_id = ? ORDER BY id', intakeId);
  }

  /** One selected intake/account; ordered delivery, stable keys, no silent legacy migration. */
  async syncOrdered(intakeId: string, identity: string, send: (event: OrderedSyncEvent) => Promise<void>) {
    if (this.syncing) throw new Error('An upload is already running.');
    if (!identity.trim()) throw new Error('Sign in before uploading.');
    const region = await this.region(intakeId);
    if (!bankFor(region)) throw new Error(UNRECOGNISED_REGION_MESSAGE);
    if (!SYNCABLE_REGIONS.includes(region)) throw new Error(REGION_NOT_SYNCABLE_MESSAGE);
    const regionBank = bankFor(region)!;
    let version = '';
    this.syncing = true;
    try {
      await this.db.withExclusiveTransactionAsync(async (tx) => {
        version = await this.checkIntake(tx, intakeId);
        const sync = await tx.getFirstAsync<{ identity: string | null }>(
          'SELECT identity FROM intake_sync_state WHERE intake_id = ?', intakeId);
        if (!sync) throw new Error('This older assessment has no ordered upload history. Start a new assessment; its data is retained.');
        if (sync.identity && sync.identity !== identity) throw new Error('This assessment is linked to a different account or server.');
        await tx.runAsync('UPDATE intake_sync_state SET identity = ? WHERE intake_id = ?', identity, intakeId);
      });
      let sent = 0;
      for (const item of await this.pending(intakeId)) {
        const payload = JSON.parse(item.payload);
        if (payload.contentVersion !== version || (payload.kind === 'context'
          ? !payload.context || !Array.isArray(payload.context.appAnswers) || !Array.isArray(payload.context.movements)
          : !isValidAnswerFor(payload.answer, regionBank))) throw new Error('Queued content is invalid. Sync stopped; data retained.');
        await this.db.runAsync('UPDATE intake_outbox SET attempts = attempts + 1 WHERE id = ?', item.id);
        // The shoulder's events stay exactly as they were (no `region`: absent means the shoulder). Every other region names itself.
        await send({ ...payload, kind: payload.kind === 'context' ? 'context' : 'answer',
          intakeId, idempotencyKey: `${intakeId}:${item.id}`, ...(region === LEGACY_REGION ? {} : { region }) });
        await this.db.runAsync('DELETE FROM intake_outbox WHERE id = ?', item.id);
        sent++;
      }
      return { sent, remaining: (await this.pending(intakeId)).length };
    } finally { this.syncing = false; }
  }

  // Legacy answer-only interface, retained for earlier integrations/tests.
  // The app uses syncOrdered with authenticated ApiClient acknowledgements.
  // This interface stops at a context event rather than silently skipping it.
  async sync(send: (event: SyncEvent) => Promise<void>) {
    if (this.syncing) return;
    this.syncing = true;
    try {
      for (const item of await this.pending()) {
        const payload = JSON.parse(item.payload) as Pick<SyncEvent, 'answer' | 'contentVersion'>;
        if (!isValidAnswer(payload.answer) || payload.contentVersion !== CONTENT_VERSION) {
          throw new Error('Queued answer content is invalid. Sync stopped.');
        }
        await this.db.runAsync('UPDATE intake_outbox SET attempts = attempts + 1 WHERE id = ?', item.id);
        await send({ ...payload, intakeId: item.intake_id, idempotencyKey: `${item.intake_id}:${item.id}` });
        await this.db.runAsync('DELETE FROM intake_outbox WHERE id = ?', item.id);
      }
    } finally { this.syncing = false; }
  }
}
