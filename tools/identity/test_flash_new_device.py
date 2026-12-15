import sys
import struct
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch
from datetime import datetime, timedelta, timezone
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import NameOID
import flash_new_device as flash

class ProvisionTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        key = ec.generate_private_key(ec.SECP256R1())
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, 'test root')])
        now = datetime.now(timezone.utc)
        cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
                .serial_number(1).not_valid_before(now-timedelta(days=1)).not_valid_after(now+timedelta(days=1))
                .add_extension(x509.BasicConstraints(ca=True,path_length=None),critical=True)
                .add_extension(x509.KeyUsage(digital_signature=True,content_commitment=False,key_encipherment=False,
                    data_encipherment=False,key_agreement=False,key_cert_sign=True,crl_sign=True,encipher_only=False,decipher_only=False),critical=True)
                .sign(key,hashes.SHA256()))
        self.cert = cert.public_bytes(serialization.Encoding.PEM)
        self.pin = cert.fingerprint(hashes.SHA256()).hex()
        (self.root/'root.pem').write_bytes(self.cert)
        (self.root/'root.key').write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
        (self.root/'generator.py').touch()
        self.apk = self.root/'app.apk'
        self.write_apk(self.cert, self.pin)
        self.build = self.root/'build'
        self.build.mkdir()
        def entry(kind, subtype, address, size, name):
            return struct.pack('<HBBII16sI', 0x50aa, kind, subtype, address, size, name.encode(), 0)
        (self.build/'partitions.bin').write_bytes(
            entry(1,2,0x9000,0x5000,'nvs') + entry(1,0,0xe000,0x2000,'otadata') +
            entry(0,16,0x10000,0x1e0000,'app0') + entry(0,17,0x1f0000,0x1e0000,'app1'))
        (self.build/'bootloader.bin').write_bytes(b'boot')
        (self.build/'firmware.bin').write_bytes(b'app')
        self.args=['--issuer-cert',str(self.root/'root.pem'),'--issuer-key',str(self.root/'root.key'),
                   '--nvs-generator',str(self.root/'generator.py'),'--apk',str(self.apk),'--build-dir',str(self.build),
                   '--port','COMTEST','--development-plaintext']
        self.calls=[]

    def tearDown(self): self.tmp.cleanup()
    def write_apk(self, cert, pin):
        with zipfile.ZipFile(self.apk, 'w') as z:
            z.writestr('assets/euphoria-manufacturer-root.pem',cert)
            z.writestr('assets/euphoria-manufacturer-root.sha256',pin)
    def fake_tool(self, port, *args):
        self.calls.append(args)
        if args[0]=='flash-id': return 'Detected flash size: 4MB'
        if args[0]=='read-mac': return 'MAC: 01:23:45:67:89:ab'
        if args[0]=='read-flash':
            Path(args[3]).write_bytes(b'\xff' * int(args[2],16))
        return ''
    def fake_prepare(self, command, check):
        out=Path(command[command.index('--out')+1]); out.mkdir()
        (out/'factory-nvs.bin').write_bytes(b'x'*0x5000)
    def test_fresh_board_is_provisioned_and_flashed(self):
        with patch.object(flash,'run_esptool',side_effect=self.fake_tool), patch.object(flash.subprocess,'run',side_effect=self.fake_prepare):
            flash.main(self.args)
        self.assertEqual(sum('write-flash' in call for call in self.calls),1)
    def test_apk_pin_mismatch_never_touches_board(self):
        self.write_apk(self.cert,'0'*64)
        with patch.object(flash,'run_esptool',side_effect=self.fake_tool):
            with self.assertRaisesRegex(ValueError,'does not match'): flash.main(self.args)
        self.assertEqual(self.calls,[])
    def test_existing_nvs_never_flashes(self):
        def occupied(port,*args):
            result=self.fake_tool(port,*args)
            if args[0]=='read-flash': Path(args[3]).write_bytes(b'\x00'*int(args[2],16))
            return result
        with patch.object(flash,'run_esptool',side_effect=occupied):
            with self.assertRaisesRegex(ValueError,'not blank'): flash.main(self.args)
        self.assertFalse(any('write-flash' in call for call in self.calls))

    def test_existing_ota_selection_never_flashes(self):
        def occupied(port,*args):
            result=self.fake_tool(port,*args)
            if args[0]=='read-flash' and args[1]=='0xe000': Path(args[3]).write_bytes(b'\x00'*int(args[2],16))
            return result
        with patch.object(flash,'run_esptool',side_effect=occupied):
            with self.assertRaisesRegex(ValueError,'OTA selection'): flash.main(self.args)
        self.assertFalse(any('write-flash' in call for call in self.calls))

if __name__ == '__main__': unittest.main()
