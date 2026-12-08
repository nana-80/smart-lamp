from SCons.Script import COMMAND_LINE_TARGETS

if any("upload" in str(target).lower() or "erase" in str(target).lower()
       for target in COMMAND_LINE_TARGETS):
    raise RuntimeError("Security fixture is build-only. Flashing can irreversibly change eFuses.")
