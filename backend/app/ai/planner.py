import re
from typing import get_args

from pydantic import ValidationError

from ..schema import Options, Tool
from ..storage import Problem

ANALYSIS = {"chat", "summary", "notes", "flashcards", "quiz", "slides", "translate"}
ALIASES = {
    "word": "docx",
    "powerpoint": "pptx",
    "excel": "xlsx",
    "text": "txt",
    "markdown": "md",
}
FORMATS = "pdf|docx|word|powerpoint|pptx|excel|xlsx|text|txt|markdown|md|csv|json|png|jpg|jpeg|webp|gif|bmp|ico|avif|tiff|heic"


def rules(req):
    base = req.options()
    if base.tool != "auto":
        return [base]
    q = req.prompt.lower().strip()
    if not q:
        raise Problem("Enter a request or pick a tool.")

    def match(pattern):
        return re.search(pattern, q)

    output = match(
        r"\b(?:to|as|into|in)\s+(?:a |an |one |single |a single |one single )?("
        + FORMATS
        + r")\b"
    )
    target = ALIASES.get(output[1], output[1]) if output else ""
    selected = match(r"pages?\s+((?:\d+)(?:(?:\s*(?:,|and|-)\s*(?:and\s+)?)(?:\d+))*)")
    page_spec = (
        re.sub(r",?\s*and\s*", ",", selected[1]).replace(" ", "") if selected else ""
    )
    width = match(r"(\d{2,5})\s*(?:pixels?|px|wide|width)")
    quality = match(r"(\d{2,3})\s*%")

    def build(tool, **kwargs):
        return Options.model_validate({**base.model_dump(), "tool": tool, **kwargs})

    if match("compare|difference"):
        return [build("compare", target="docx")]
    if match(r"(?:extract|export).*table"):
        return [build("tables")]
    if match(r"(?:delete|remove).*page"):
        return [build("delete_pages", pages=page_spec)]
    if match(r"(?:select|extract|keep).*page") and not target:
        return [build("extract_pages", pages=page_spec)]
    if match(r"searchable"):
        return [build("searchable")]
    if match(r"\bocr\b|extract.*text|read.*scan"):
        return [build("ocr")]
    if match("background"):
        return [build("background", target="png")]
    if match("merge|combine|single pdf"):
        return [build("merge")]
    if match(r"\bsplit\b"):
        return [build("split", pages=page_spec)]
    if match("rotate"):
        angle = match("90|180|270")
        return [build("rotate", angle=int(angle[0]) if angle else 90, pages=page_spec)]
    if match("missing values|summarize columns"):
        return [build("analyze")]
    if match(r"chart"):
        return [build("chart")]
    steps = []
    for tool, pattern, numeric in [
        ("slides", r"presentation|\bslides?\b", r"(\d+)[ -]*slides?"),
        ("summary", r"summari[sz]|summary|takeaways|important points", ""),
        (
            "notes",
            r"(?:short|study|revision|create|make|generate) notes|study guide",
            "",
        ),
        ("flashcards", r"flash\s*cards?", r"(\d+) flash"),
        (
            "quiz",
            r"mcq|quiz|interview questions|practice questions|multiple.choice|questions and answers",
            r"(\d+) (?:interview |practice )?(?:questions|mcq)",
        ),
        ("translate", r"translat", ""),
    ]:
        if match(pattern):
            num = match(numeric) if numeric else None
            steps.append(
                build(
                    tool,
                    count=int(num[1]) if num else req.count,
                    target=target if target in ("pdf", "docx", "txt", "md") else "",
                )
            )
    if steps:
        return steps
    if match("gr[ae]yscale"):
        return [build("grayscale", target=target)]
    if match("metadata"):
        return [build("clean", target=target)]
    if target or width or match("compress|resize"):
        if match("resize") and not width and not base.width:
            return []
        return [
            build(
                "convert" if target else "resize" if width else "compress",
                target=target,
                width=int(width[1]) if width else base.width,
                quality=int(quality[1])
                if quality
                else 55
                if match("compress")
                else base.quality,
                archive=bool(match(r"\bzip\b")),
                pages=page_spec,
            )
        ]
    if match(r"\bzip\b"):
        return [build("archive")]
    if match(r"\b(convert|resize|turn|make|change|delete|remove|export|watermark)\b"):
        return []
    return [build("chat")]


def plan(req, types, provider, progress):
    """Only the user's request and types enter planning. No document passages or paths."""
    fallback = rules(req)
    if req.tool != "auto" or not req.ai or not provider.kind:
        return fallback
    allowed = [
        t for t in get_args(Tool) if t not in ("auto", "export", "unlock", "protect")
    ]
    fields = {
        "tool": {"type": "string", "enum": allowed},
        "target": {"type": "string"},
        "count": {"type": "integer"},
        "pages": {"type": "string"},
        "language": {"type": "string"},
        "width": {"type": "integer"},
        "height": {"type": "integer"},
        "quality": {"type": "integer"},
        "archive": {"type": "boolean"},
        "label": {"type": "string"},
    }
    schema = {
        "type": "object",
        "properties": {
            "steps": {
                "type": "array",
                "items": {"type": "object", "properties": fields, "required": ["tool"]},
            }
        },
        "required": ["steps"],
    }
    try:
        raw = provider.ask(
            "Select up to five safe file tools. Each runs on the original selection. Return empty steps if ambiguous. Use lowercase extensions, docx for Word. Use chat for questions, slides for editable presentations, convert for image-only PDF to PPTX. Include a target for requested text exports. For a combined resize/convert/zip use one convert step with width and archive=true. Use merge for one combined PDF. Omit unused parameters.",
            {"request": req.prompt, "types": types},
            schema,
        )
        if not isinstance(raw["steps"], list) or len(raw["steps"]) > 5:
            raise ValueError
        result = []
        for values in raw["steps"]:
            if values["tool"] not in allowed or set(values) - set(fields):
                raise ValueError
            result.append(
                Options.model_validate({**req.options().model_dump(), **values})
            )
        progress("Validated AI tool selection")
        return result
    except (ValidationError, KeyError, ValueError, TypeError, Problem) as e:
        if fallback and all(s.tool not in ANALYSIS for s in fallback):
            progress("AI unavailable or invalid plan · used local commands")
            return fallback
        if isinstance(e, Problem):
            raise
        raise Problem("Invalid tool selection. Try a more specific command.")
