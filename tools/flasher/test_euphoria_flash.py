import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import euphoria_flash as flasher


class FlasherTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.folder = Path(self.temp.name)
        names = ('bootloader.bin', 'partitions.bin', 'boot_app0.bin', 'firmware.bin')
        for name in names:
            (self.folder / name).write_bytes(name.encode())
        checksums = {name: hashlib.sha256((self.folder / name).read_bytes()).hexdigest() for name in names}
        (self.folder / 'checksums.json').write_text(json.dumps(checksums), encoding='utf-8')
        self.module_path = patch.object(flasher, '__file__', str(self.folder / 'euphoria_flash.py'))
        self.module_path.start()
        self.addCleanup(self.module_path.stop)
        ports = patch('serial.tools.list_ports.comports', return_value=[SimpleNamespace(device='COMTEST', description='ESP32')])
        ports.start()
        self.addCleanup(ports.stop)

    def test_saved_data_prevents_writing(self):
        calls = []
        def fake_esptool(*args):
            calls.append(args)
            if 'flash-id' in args:
                return 'Detected flash size: 4 MB'
            if 'read-flash' in args:
                Path(args[-1]).write_bytes(b'\x00' * int(args[-2], 16))
            return ''
        with patch.object(flasher, 'esptool', side_effect=fake_esptool), patch('builtins.input', return_value='1'):
            with self.assertRaisesRegex(RuntimeError, 'Saved data'):
                flasher.main()
        self.assertFalse(any('write-flash' in args for args in calls))

    def test_blank_board_writes_and_verifies_all_images(self):
        calls = []
        def fake_esptool(*args):
            calls.append(args)
            if 'flash-id' in args:
                return 'Detected flash size: 4 MB'
            if 'read-flash' in args:
                Path(args[-1]).write_bytes(b'\xff' * int(args[-2], 16))
            return ''
        with patch.object(flasher, 'esptool', side_effect=fake_esptool), patch('builtins.input', side_effect=['1', 'FLASH']):
            flasher.main()
        self.assertEqual(sum('write-flash' in args for args in calls), 1)
        self.assertEqual(sum('verify-flash' in args for args in calls), 1)
        for command in ('write-flash', 'verify-flash'):
            self.assertTrue(all(address in next(args for args in calls if command in args) for address in ('0x1000', '0x8000', '0xe000', '0x10000')))


if __name__ == '__main__':
    unittest.main()
