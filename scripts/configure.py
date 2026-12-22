"""Initialize local configuration once. Never overwrite an existing secret."""

import re
import secrets
from pathlib import Path

root = Path(__file__).resolve().parent.parent
dest = root / ".env"
text = (dest if dest.exists() else root / ".env.example").read_text("utf8")
for name in ("SECRET_KEY", "POSTGRES_PASSWORD"):
    line = name + "=" + secrets.token_hex(32)
    if re.search("^" + name + "=", text, re.M):
        text = re.sub("^" + name + "=$", line, text, flags=re.M)
    else:
        text += "\n" + line + "\n"
dest.write_text(text, encoding="utf8")
dest.chmod(0o600)
print("Local configuration is ready.")
