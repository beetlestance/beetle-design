# Security

## Supported versions

Use the latest published release for security fixes. Older releases have no guaranteed
backports. Please report suspected vulnerabilities even if you can only reproduce them on
an older installation. See [version support and upgrades](docs/system/release.md#version-support).

## Reporting a concern

Keep sensitive details out of public issues, pull requests and discussions. Use
[GitHub's private reporting form](https://github.com/beetlestance/beetle-design/security/advisories/new)
if available. If you cannot access the form, contact a Beetlestance maintainer privately
to agree on a confidential channel before sharing details.

Include the release or commit, affected component, deployment mode, observed behaviour
and impact. Use a minimal synthetic example. Remove tokens, cookies, private designs,
personal information and production logs.

## Operating an installation

The default configuration is for loopback access. Follow the
[network access guide](https://www.beetlestance.com/design/docs/guides/network-access/)
for HTTPS and OpenID Connect. The [security model](docs/system/security.md) covers
sessions, permissions and service accounts.

Before upgrading, read the [release notes](CHANGELOG.md) and follow the
[backup and restore guide](https://www.beetlestance.com/design/docs/guides/backup-restore/).
The [release process](docs/system/release.md) describes image digests, provenance and software bills of materials.
