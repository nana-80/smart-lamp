"""Interactive Windows flasher for a blank Euphoria test ESP32."""
import hashlib
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path


def esptool(*args):
    command = [sys.executable, '--esptool', *map(str, args)]
    result = subprocess.run(command, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    if result.returncode:
        raise RuntimeError(result.stdout[-3000:])
    return result.stdout


def main():
    from serial.tools import list_ports
    folder = Path(sys.executable).resolve().parent if getattr(sys, 'frozen', False) else Path(__file__).resolve().parent
    manifest = json.loads((folder / 'checksums.json').read_text(encoding='utf-8'))
    for name, digest in manifest.items():
        if hashlib.sha256((folder / name).read_bytes()).hexdigest() != digest:
            raise RuntimeError(f'{name} is missing or does not match the package checksum.')

    ports = list(list_ports.comports())
    if not ports:
        raise RuntimeError('No serial ports found. Connect the ESP32 with a USB data cable.')
    print('\nAvailable serial ports:')
    for index, port in enumerate(ports, 1):
        print(f'  {index}. {port.device} - {port.description}')
    choice = input('\nEnter the number for your ESP32: ').strip()
    if not choice.isdigit() or not 1 <= int(choice) <= len(ports):
        raise RuntimeError('Invalid port selection. Run the flasher again.')
    port = ports[int(choice) - 1].device
    print('\nChecking the ESP32. This may take a moment...', flush=True)
    common = ('--chip', 'esp32', '--port', port)
    info = esptool(*common, 'flash-id')
    if not re.search(r'Detected flash size:\s*4\s*MB', info, re.IGNORECASE):
        raise RuntimeError('This package requires an original ESP32 with 4 MB flash.')

    with tempfile.TemporaryDirectory(prefix='euphoria-flash-') as temp:
        for address, length, name in ((0x9000, 0x5000, 'nvs'), (0xe000, 0x2000, 'ota')):
            target = Path(temp) / (name + '.bin')
            esptool(*common, 'read-flash', hex(address), hex(length), target)
            contents = target.read_bytes()
            if len(contents) != length or any(value != 0xff for value in contents):
                raise RuntimeError('Saved data was found on this board. Use a blank ESP32 for this package.')

        print('\nReady to flash the blank ESP32 on ' + port + '.')
        if input('Type FLASH to continue: ').strip() != 'FLASH':
            print('Cancelled. No firmware was written.')
            return
        print('\nFlashing. Keep the USB cable connected...', flush=True)
        images = ('0x1000', folder / 'bootloader.bin', '0x8000', folder / 'partitions.bin',
                  '0xe000', folder / 'boot_app0.bin', '0x10000', folder / 'firmware.bin')
        esptool(*common, '--baud', '460800', 'write-flash', *images)
        print('Verifying written images...', flush=True)
        esptool(*common, '--baud', '460800', 'verify-flash', *images)
        print('\nFlash verified. Disconnect and reconnect power, then hold BOOT for 3 seconds to pair.')


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == '--esptool':
        import esptool as esp
        esp.main(sys.argv[2:])
    else:
        try:
            main()
        except Exception as error:
            print('\nCould not complete flashing:', error)
            sys.exit_code = 1
        input('\nPress Enter to close...')
        sys.exit(getattr(sys, 'exit_code', 0))
