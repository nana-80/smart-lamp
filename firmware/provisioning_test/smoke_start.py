"""Start the BLE service with a throwaway secret without printing the secret."""
import secrets
import sys
import time
import serial

with serial.Serial(sys.argv[1], 115200, timeout=1) as port:
    port.dtr = False
    port.rts = True
    time.sleep(0.2)
    port.rts = False
    deadline = time.monotonic() + 30
    sent = False
    result = None
    while time.monotonic() < deadline:
        line = port.readline().decode("ascii", errors="replace").strip()
        if line == "TEST_WAITING_FOR_SETUP_CODE" and not sent:
            port.write((secrets.token_hex(32) + "\n").encode("ascii"))
            sent = True
        elif line in ("TEST_BLE_READY", "TEST_SETUP_FAILED"):
            result = line
            break
    print(result or "TEST_TIMEOUT")
    if result != "TEST_BLE_READY":
        raise SystemExit(1)
