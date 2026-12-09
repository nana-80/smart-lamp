"""USB-only test helper. Run locally; never paste the displayed code into chat."""
import secrets
import sys
import time

import serial


def generate_setup_code(phone_confirmation):
    # Public, shared test value: this mode does not authenticate device identity.
    return '01' * 32 if phone_confirmation else secrets.token_hex(32)


def main():
    if len(sys.argv) not in (2, 3) or (len(sys.argv) == 3 and sys.argv[2] != '--phone-confirmation'):
        raise SystemExit("Usage: python start_test.py COM5 [--phone-confirmation]")
    phone_confirmation = len(sys.argv) == 3
    setup_code = generate_setup_code(phone_confirmation)
    with serial.Serial(sys.argv[1], 115200, timeout=1) as port:
        port.dtr = False
        port.rts = True
        time.sleep(0.2)
        port.rts = False
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            line = port.readline().decode("ascii", errors="replace").strip()
            if line == "TEST_WAITING_FOR_SETUP_CODE":
                break
        else:
            raise SystemExit("The provisioning test firmware did not respond.")
        port.write((setup_code + "\n").encode("ascii"))
        deadline = time.monotonic() + 20
        while time.monotonic() < deadline:
            line = port.readline().decode("ascii", errors="replace").strip()
            if line == "TEST_BLE_READY":
                print("BLE test service is ready.")
                if phone_confirmation:
                    print("Development phone-confirmation mode: device identity is NOT authenticated. Use only on a trusted test network.")
                else:
                    print("Enter this one-time setup code on your phone; do not share it:")
                    print(setup_code)
                break
            if line == "TEST_SETUP_FAILED":
                raise SystemExit("The device refused setup; check that it is not already provisioned.")
        else:
            raise SystemExit("The BLE test service did not start.")
        setup_code = None
        print("Waiting for Wi-Fi confirmation. Press Ctrl+C to stop watching.")
        while True:
            line = port.readline().decode("ascii", errors="replace").strip()
            if line == "TEST_WIFI_CONNECTED":
                print("The device reports a Wi-Fi connection.")
            elif line == "TEST_WIFI_DISCONNECTED":
                print("The device reports a Wi-Fi disconnection.")


if __name__ == "__main__":
    main()
