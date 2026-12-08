# Legacy security and migration notes

The legacy firmware formerly contained a fixed setup access-point password and accepts Wi-Fi setup through its web server. The fixed password has been removed; builds of the legacy firmware now require an externally supplied password. Treat the former password as public and do not reuse it for any device or network. This is not an acceptable production provisioning design. Credentials may also exist in original local environment files or repository history; a full audit and rotation assessment is required before publication.

The intended implementation must use per-device authentication and secure provisioning. No legacy firmware should be deployed as the Euphoria product merely because it compiles.
