from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Tool = Literal[
    "auto",
    "convert",
    "merge",
    "split",
    "compress",
    "rotate",
    "delete_pages",
    "extract_pages",
    "reorder",
    "number",
    "watermark",
    "images",
    "tables",
    "searchable",
    "protect",
    "unlock",
    "resize",
    "crop",
    "grayscale",
    "clean",
    "background",
    "ocr",
    "summary",
    "chat",
    "translate",
    "notes",
    "flashcards",
    "quiz",
    "slides",
    "compare",
    "archive",
    "export",
    "analyze",
    "chart",
]


class Options(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    tool: Tool = "auto"
    target: str = Field("", pattern="^[a-z0-9]{0,8}$")
    pages: str = Field("", max_length=2500, pattern=r"^[0-9, \-]*$")
    width: int = Field(0, ge=0, le=8192)
    height: int = Field(0, ge=0, le=8192)
    left: int = Field(0, ge=0, le=30000)
    top: int = Field(0, ge=0, le=30000)
    angle: Literal[90, 180, 270] = 90
    quality: int = Field(82, ge=10, le=100)
    dpi: int = Field(144, ge=72, le=300)
    label: str = Field("", max_length=160)
    count: int = Field(8, ge=1, le=40)
    theme: Literal["Indigo", "Forest", "Onyx"] = "Indigo"
    audience: str = Field("Students", max_length=100)
    density: Literal["Light", "Balanced", "Dense"] = "Balanced"
    notes: bool = True
    style: Literal["Student", "Beginner", "Professional", "Technical", "Academic"] = (
        "Student"
    )
    length: str = Field("Medium", max_length=60)
    archive: bool = False
    language: str = Field("Hindi", max_length=60)


class Request(Options):
    files: list[str] = Field(min_length=1, max_length=20)
    prompt: str = Field("", max_length=3000)
    text: str = Field("", max_length=200000)
    ai: bool = False
    password: str = Field("", max_length=100, exclude=True)

    def options(self):
        return Options(**self.model_dump(include=set(Options.model_fields)))
