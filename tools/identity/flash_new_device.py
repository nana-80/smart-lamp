#!/usr/bin/env python3
"""Flash a fresh development ESP32 and enroll its own manufacturer-signed identity.

Run only on the trusted provisioning computer. Never distribute the issuer key.
"""
import argparse
import hashlib
import re
import struct
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes

ROOT = Path(__file__).resolve().parents[2]
IDENTITY_TOOL = Path(__file__).with_name('prepare_factory_identity.py')


def partition_table(data):
    result = {}
    for offset in range(0, min(len(data), 0xc00), 32):
        entry = data[offset:offset + 32]
        if len(entry) < 32 or entry[:2] != b'\xaa\x50':
            break
        _, kind, subtype, address, size, raw_name, flags = struct.unpack('<HBBII16sI', entry)
        name = raw_name.split(b'\0', 1)[0].decode('ascii')
        if name in result or not size or address + size > 0x400000 or flags:
            raise ValueError('Invalid, encrypted, or unsupported partition table')
        result[name] = (kind, subtype, address, size)
    nvs = result.get('nvs')
    app = result.get('app0')
    if not nvs or nvs[:2] != (1, 2) or not app or app[:2] != (0, 16):
        raise ValueError('Firmware must use a standard NVS and OTA app0 layout')
    regions = sorted((v[2], v[2]+v[3]) for v in result.values())
    if any(a[1] > b[0] for a, b in zip(regions, regions[1:])):
        raise ValueError('Partition regions overlap')
    ota = result.get('otadata')
    if not ota or ota[:2] != (1, 0):
        raise ValueError('Firmware must contain an OTA selection partition')
    return nvs, app, ota


def check_apk_trust(apk_path, issuer_pem):
    root = x509.load_pem_x509_certificate(issuer_pem)
    pin = root.fingerprint(hashes.SHA256()).hex()
    with zipfile.ZipFile(apk_path) as apk:
        def asset(name):
            matches = [n for n in apk.namelist() if n == 'assets/' + name]
            if len(matches) != 1:
                raise ValueError('APK is missing its unique ' + name + ' asset')
            return apk.read(matches[0])
        apk_root = x509.load_pem_x509_certificate(asset('euphoria-manufacturer-root.pem'))
        apk_pin = asset('euphoria-manufacturer-root.sha256').decode('ascii').strip().lower()
    if apk_root.fingerprint(hashes.SHA256()).hex() != pin or apk_pin != pin:
        raise ValueError('Issuer certificate does not match the root and pin in the APK')
    return pin


def choose_port(explicit):
    if explicit:
        return explicit
    from serial.tools import list_ports
    candidates = [p.device for p in list_ports.comports() if p.vid in (0x10c4, 0x1a86, 0x0403)]
    if len(candidates) != 1:
        raise ValueError('Connect exactly one USB-serial ESP32 or specify --port')
    return candidates[0]


def run_esptool(port, *args):
    command = [sys.executable, '-m', 'esptool', '--chip', 'esp32', '--port', port, *map(str, args)]
    result = subprocess.run(command, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if result.returncode:
        raise RuntimeError('ESP32 operation failed: ' + result.stdout[-2000:])
    return result.stdout


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--issuer-cert', type=Path, required=True, help='Manufacturer public certificate')
    parser.add_argument('--issuer-key', type=Path, required=True, help='Private signing key; keep on trusted workstation')
    parser.add_argument('--apk', type=Path, required=True, help='Exact APK to be used for pairing')
    parser.add_argument('--nvs-generator', type=Path, required=True, help='ESP-IDF nvs_partition_gen.py')
    parser.add_argument('--build-dir', type=Path, default=ROOT / 'firmware/.pio/build/esp32-secure-led-test')
    parser.add_argument('--port', help='ESP32 serial port (auto-detected if omitted)')
    parser.add_argument('--development-plaintext', action='store_true', required=True,
                        help='Acknowledge this is unencrypted development provisioning')
    args = parser.parse_args(argv)
    build = args.build_dir.resolve()
    boot, table, firmware = (build / name for name in ('bootloader.bin', 'partitions.bin', 'firmware.bin'))
    nvs, app, ota = partition_table(table.read_bytes())
    if firmware.stat().st_size > app[3] or boot.stat().st_size > 0x7000:
        raise ValueError('Firmware or bootloader does not fit its partition')
    check_apk_trust(args.apk, args.issuer_cert.read_bytes())
    if not args.nvs_generator.is_file() or not args.issuer_key.is_file():
        raise ValueError('Issuer key or ESP-IDF NVS generator is missing')
    port = choose_port(args.port)
    flash_info = run_esptool(port, 'flash-id')
    if not re.search(r'Detected flash size:\s*4\s*MB', flash_info, re.IGNORECASE):
        raise ValueError('This development image requires a 4 MB ESP32 flash chip')
    mac_output = run_esptool(port, 'read-mac')
    mac = re.search(r'(?im)^\s*(?:MAC|MAC address):\s*([0-9a-f:]{17})\s*$', mac_output)
    if not mac:
        raise ValueError('Could not determine the ESP32 Wi-Fi MAC address')
    device_id = mac.group(1).replace(':', '').lower()
    with tempfile.TemporaryDirectory(prefix='euphoria-provision-') as temporary:
        tmp = Path(temporary)
        existing = tmp / 'existing-nvs.bin'
        run_esptool(port, 'read-flash', hex(nvs[2]), hex(nvs[3]), existing)
        data = existing.read_bytes()
        if len(data) != nvs[3] or any(value != 0xff for value in data):
            raise ValueError('NVS is not blank. Refusing to overwrite existing identity or saved data.')
        ota_data = tmp / 'existing-ota.bin'
        run_esptool(port, 'read-flash', hex(ota[2]), hex(ota[3]), ota_data)
        if len(ota_data.read_bytes()) != ota[3] or any(value != 0xff for value in ota_data.read_bytes()):
            raise ValueError('OTA selection data is not blank. Refusing to alter an existing installation.')
        out = tmp / 'unit'
        subprocess.run([sys.executable, str(IDENTITY_TOOL), '--device-id', device_id,
                        '--issuer-cert', str(args.issuer_cert.resolve()), '--issuer-key', str(args.issuer_key.resolve()),
                        '--nvs-generator', str(args.nvs_generator.resolve()), '--nvs-size', hex(nvs[3]),
                        '--out', str(out), '--development-plaintext'], check=True)
        image = out / 'factory-nvs.bin'
        if image.stat().st_size != nvs[3]:
            raise ValueError('Generated identity image has an unexpected size')
        print('Flashing firmware and a unique identity to', port, flush=True)
        run_esptool(port, '--baud', '460800', 'write-flash',
                    '0x1000', boot, '0x8000', table, hex(nvs[2]), image, hex(app[2]), firmware)
    print('Flash verified. Unique device identity:', device_id)
    print('Hold BOOT to enter pairing mode and use the verified APK.')


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, RuntimeError, subprocess.CalledProcessError, zipfile.BadZipFile) as error:
        print('Provisioning stopped:', error, file=sys.stderr)
        sys.exit(1)
