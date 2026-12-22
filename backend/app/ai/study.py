"""Source-only study aids for offline use. No model or invented answers."""

import random
import re

from ..converters.slides import deck
from ..storage import Problem
from .retrieval import keywords


def facts(evidence):
    seen = set()
    for number, passage in enumerate(evidence, 1):
        lines = passage.body.splitlines()
        if len(lines) > 2 and not lines[1].strip() and len(lines[0]) < 80:
            lines = lines[2:]
        text = " ".join(
            s.strip()
            for s in lines
            if s.strip()
            and (len(s) > 26 or s.endswith((".", "?", "!")) or s[0].islower())
        )
        for sentence in re.split(r"(?<=[.?!])\s+", text):
            sentence = sentence.strip()
            if (
                not 34 <= len(sentence) <= 350
                or (sentence[0].islower() and number > 1)
                or (not sentence.endswith((".", "!", "?")) and number < len(evidence))
                or len(keywords(sentence)) < 3
                or sentence in seen
            ):
                continue
            seen.add(sentence)
            yield sentence, number


def local_study(step, evidence, folder):
    items = list(facts(evidence))
    if step.tool == "slides":
        if len(items) < step.count:
            raise Problem(
                f"Found {len(items)} usable sentences. Choose fewer slides or add more text."
            )
        outline = []
        for i in range(step.count):
            section = items[
                i * len(items) // step.count : (i + 1) * len(items) // step.count
            ]
            points = section[: {"Light": 2, "Balanced": 3, "Dense": 4}[step.density]]
            first = points[0][0]
            subject = re.split(
                r"\s+(?:store|stores|give|gives|use|uses|can|remove|follows|repeatedly|checks|reduces|lets|divides|occurs|associate|explores|records|reuses|chooses|describes|accounts|is|are|has|have)\s+",
                first,
                maxsplit=1,
            )[0]
            title = " ".join(subject.split()[:7]).rstrip(".,?!")
            if len(subject.split()) > 7:
                title += "…"
            outline.append(
                {
                    "title": title,
                    "points": [f"[{n}] {s}" for s, n in points],
                    "notes": "\n".join(f"{s} [{n}]" for s, n in section),
                }
            )
        dest = folder / "Study-slides.pptx"
        deck(outline, dest, step)
        return "\n".join(
            f"{i}. " + s["title"] + " " + s["points"][0].split()[0]
            for i, s in enumerate(outline, 1)
        ), dest
    rng = random.Random(77)
    pairs = []
    for text, n in items:
        terms = keywords(text)
        words = [w for w in re.findall(r"\b[\w-]{4,}\b", text) if w.casefold() in terms]
        if words:
            pairs.append((text, n, max(words, key=len)))
    if len(pairs) < step.count:
        raise Problem(
            f"This source supports {len(pairs)} fill-in-the-blank items. Choose a smaller count or add more text."
        )
    exercises = []
    for i, (text, n, word) in enumerate(pairs[: step.count], 1):
        question = text.replace(word, "_____")
        if step.tool == "flashcards":
            exercises.append(f"Card {i} · {question}\nBack · {word} [{n}]")
        else:
            choices = sorted(
                {w for _, _, w in pairs if w.casefold() not in text.casefold()}
            )
            if len(choices) < 3:
                raise Problem(
                    "A local quiz needs more distinct terms. Try flashcards or add more text."
                )
            options = rng.sample(choices, 3) + [word]
            rng.shuffle(options)
            answers = "   ".join(
                f"{chr(65 + j)}. {value}" for j, value in enumerate(options)
            )
            exercises.append(
                f"{i}. {question}\n{answers}\nAnswer · {chr(65 + options.index(word))} [{n}]"
            )
    return "\n\n".join(exercises), None
