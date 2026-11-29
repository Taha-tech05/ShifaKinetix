"""Everyday wordings the live shoulder phrase list must catch (docs/pending.md Z-B). Made-up sentences, no patient data.

A hit only opens the fixed question; it never answers it. These sentences pin the gaps that were found and closed. They do NOT
measure how many real wordings are caught: matching is word for word, so other wordings are still missed.
"""

import pytest

from app import phrase_detector

DANGER = [
    ("my arm has gone numb", "numb"), ("my arm will not move", "unable"), ("my shoulder will not move", "unable"),
    ("i am not able to move my arm", "unable"), ("i cannot feel my arm", "numb"), ("my arm has gone to sleep", "numb"),
    ("my shoulder has come out", "shape"), ("i dislocated my shoulder", "shape"), ("the pins and needles will not go away", "tingling"),
    ("my arm has gone cold", "temperature"), ("my shoulder is really swollen", "swelling"), ("i cannot get my breath", "breathing"),
    ("my chest feels tight", "chest"),
]
ORDINARY = [
    "my shoulder hurts when i lift my arm", "it is painful to move my arm but i can", "i can move my arm slowly", "there is a little swelling",
    "my shoulder clicks sometimes", "lifting a bag makes it ache", "i had a cold last month", "my arm gets tired quickly", "the pain is worse at night",
]


@pytest.mark.parametrize(("text", "question_id"), DANGER)
def test_an_everyday_danger_wording_opens_its_question(text, question_id):
    assert question_id in {hit.question_id for hit in phrase_detector.detect(text)}


@pytest.mark.parametrize("text", ORDINARY)
def test_an_ordinary_shoulder_sentence_opens_nothing(text):
    assert phrase_detector.detect(text) == []
