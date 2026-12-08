# Euphoria compatibility patch

This is NativeBase 3.4.28, distributed under the included MIT license. Its six source and compiled theme utility imports of the unmaintained `lodash.pick` package use `lodash/pick` from patched Lodash 4.18.1 or newer instead. The package dependency was updated accordingly. This is a temporary compatibility bridge; NativeBase and its older React Aria peer dependencies still need a separately tested UI-library migration.
