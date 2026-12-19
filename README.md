Standalone TypeScript content mapper for RemakeLive/TikTools-app#374 and ubugeeei-prod/vize#14943. Linux x86-64 with glibc 2.34 or newer. This development build contains only the mapper, type helpers and MIT license. It does not replace the official CLI or lint plugin.

Built from 8508dc2790f2291907e1e9eeafb934444a79d838 using Rust 1.100.0 with CARGO_PROFILE_DEV_DEBUG=0 CARGO_INCREMENTAL=0 cargo build --locked -p vize --bin vize-content-mapper. The executable was stripped. The TypeScript host uses the fork's npm/cli contentMapper metadata.

Verified with the Radio and List generic re-export cases and a full TikTools typecheck on TypeScript 7.1.0-dev.20261130.1.
