"""Check that the PlatformIO pre-script refuses flashing and erase targets."""
import runpy
import sys
import types
from pathlib import Path

script = Path(__file__).with_name("forbid_upload.py")
module = types.ModuleType("SCons.Script")
sys.modules["SCons"] = types.ModuleType("SCons")
sys.modules["SCons.Script"] = module
for target in ("upload", "uploadfs", "erase", "erase_flash"):
    module.COMMAND_LINE_TARGETS = [target]
    try:
        runpy.run_path(str(script))
    except RuntimeError:
        continue
    raise AssertionError(f"Unsafe target was accepted: {target}")
module.COMMAND_LINE_TARGETS = []
runpy.run_path(str(script))
print("PASS: upload and erase targets rejected; ordinary build permitted")
