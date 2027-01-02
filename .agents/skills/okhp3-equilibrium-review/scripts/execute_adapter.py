import asyncio
import subprocess

CLEANUP_SECONDS = 1


async def _execute(argv, timeout_seconds):
    process = await asyncio.create_subprocess_exec(
        *argv,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        stdout, stderr = await asyncio.wait_for(process.communicate(), timeout_seconds)
    except asyncio.TimeoutError as error:
        process.kill()
        # A child of the adapter can hold the pipes open, so don't wait for them to close.
        try:
            await asyncio.wait_for(process.communicate(), CLEANUP_SECONDS)
        except asyncio.TimeoutError:
            pass
        raise subprocess.TimeoutExpired(argv, timeout_seconds) from error
    return subprocess.CompletedProcess(
        argv,
        process.returncode,
        stdout.decode("utf-8", errors="replace"),
        stderr.decode("utf-8", errors="replace"),
    )


def execute_adapter(argv, timeout_seconds):
    return asyncio.run(_execute(argv, timeout_seconds))
