"""Run against the flashed identity-test image; never print setup codes or keys."""
import secrets
import sys
import time
import serial

port_name = sys.argv[1] if len(sys.argv) > 1 else "COM5"
with serial.Serial(port_name, 115200, timeout=0.2) as port:
    port.dtr = False
    port.rts = True
    time.sleep(0.15)
    port.rts = False
    deadline = time.monotonic() + 35
    submitted = False
    while time.monotonic() < deadline:
        line = port.readline().decode("utf-8", "replace").strip()
        if line == "TEST_WAITING_FOR_SETUP_CODE" and not submitted:
            port.write((secrets.token_hex(32) + "\n").encode("ascii"))
            submitted = True
        elif line == "TEST_BLE_READY":
            print(line, flush=True)
            port.write(b"!")
        elif line in ("TEST_IDENTITY_PASS", "TEST_IDENTITY_FAIL", "TEST_SETUP_FAILED", "TEST_RECONNECTING"):
            print(line, flush=True)
            sys.exit(0 if line == "TEST_IDENTITY_PASS" else 1)
    raise SystemExit("Identity test timed out")
