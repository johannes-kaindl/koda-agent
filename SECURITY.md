# Security Policy

## Supported versions

The most recently released version receives security fixes.

## Reporting a vulnerability

Please do **not** report security issues as public issues. Instead, email **code@jkaindl.de** (PGP-encrypted if you like). You'll get a prompt acknowledgement and updates on the fix.

## Scope notes

Koda talks to the chat endpoint you configure, local or hosted; a hosted provider receives your questions, the context that goes along and what Koda reads for the answer. Koda's own note tools ask before they write outside the Koda folder, and keep the previous state. Tools that other plugins offer to Koda follow those plugins' rules. Secrets found in messages are replaced by placeholders before they are sent; what does not look like a key or password is not recognized. Treat the endpoint URLs and keys in your settings as trusted local configuration.
