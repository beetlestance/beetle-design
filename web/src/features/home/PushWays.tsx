import { Command } from '../../components/Command.js';

/** How a bundle gets in today: a push token once, then `push` from where the screenshots are. */
export function PushWays() {
  const origin = window.location.origin;
  return (
    <div className="way">
      <h2>Push from a project</h2>
      <p>Create a push token on this installation, once:</p>
      <Command text="docker compose run --rm setup token" />
      <p>Then, from a Beetle Design checkout with the token in BEETLE_DESIGN_TOKEN, push a bundle folder:</p>
      <Command text={`node dist/cli/beetle-design.js push bundle ./bundle --to ${origin}`} />
      <p>or Beetle Lab’s screenshot suite:</p>
      <Command text={`node dist/cli/beetle-design.js push beetle-lab ./web/visual --to ${origin}`} />
      <p>or a Playwright project’s screenshots, from its JSON report or snapshot folders:</p>
      <Command text={`node dist/cli/beetle-design.js push playwright ./my-app --to ${origin}`} />
    </div>
  );
}
