"""Keep expensive native jobs bounded without needing a Linux-only dev setup."""

import os

from .config import MAX, TIMEOUT, env


def apply_limits():
    if os.name != "posix":
        return
    import resource

    # Native ML runtimes reserve substantial virtual address space.
    for name, limit in (
        (resource.RLIMIT_CPU, TIMEOUT),
        (resource.RLIMIT_FSIZE, MAX * 4),
        (resource.RLIMIT_NOFILE, 512),
    ):
        soft, hard = resource.getrlimit(name)
        if soft == resource.RLIM_INFINITY or soft > limit:
            resource.setrlimit(name, (limit, hard))
    if env("MEMORY_LIMIT_MB") and hasattr(resource, "RLIMIT_AS"):
        size = int(env("MEMORY_LIMIT_MB")) * 1024**2
        resource.setrlimit(resource.RLIMIT_AS, (size, size))
