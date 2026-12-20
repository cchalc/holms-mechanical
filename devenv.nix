{ pkgs, ... }: {
  # cachix management needs trusted-user in nix.conf; off so devenv evaluates without it.
  cachix.enable = false;

  # Node runs the app (Vite, Effect UI SSR, vitest). Bun is only here because tear's model
  # tests (`tear test`) run TypeScript under Bun. pnpm owns the lockfile.
  languages.javascript = {
    enable = true;
    package = pkgs.nodejs_22;
    pnpm.enable = true;
    bun.enable = true;
  };

  packages = [
    pkgs.just
    pkgs.jq
    pkgs.python3 # scripts/fizzy_sync.py, scripts/fizzy_webhook.py (stdlib only)
    pkgs.cloudflared # `just fizzy-tunnel`: a public HTTPS URL for the local Fizzy webhook receiver
  ];
}
