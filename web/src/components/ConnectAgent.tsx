/* The "Connect an agent" row, on Installation's General and on one's own Tokens page: the MCP
   address to copy, the command for Claude Code, where a token comes from, and the skill download
   for agents without MCP. */
import { useState, type ReactNode } from 'react';
import { SetRow } from './SetRow.js';

const copy = async (text: string): Promise<boolean> => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
};

/** `createToken` says where a token is made on the page showing this. */
export function ConnectAgent({ origin, createToken }: { origin: string; createToken: ReactNode }) {
  const url = `${origin}/mcp`;
  const [copied, setCopied] = useState<boolean>();
  const skill = (
    <a className="btn plain" href="/api/v1/agent-skill" download>
      Download skill
    </a>
  );
  return (
    <SetRow label="Connect an agent" action={skill}>
      <b>MCP server</b> · for agents such as Claude Code
      <div className="connect-url">
        <code>{url}</code>
        <button
          type="button"
          className="btn plain"
          aria-label="Copy the MCP address"
          onClick={() => void copy(url).then(setCopied)}
        >
          Copy
        </button>
      </div>
      <p className={`set-note${copied === false ? ' is-fail' : ''}`} role="status">
        {copied === true && 'Copied.'}
        {copied === false && 'The browser did not allow copying; select the address and copy it.'}
      </p>
      <p className="dim">
        {createToken}, then put it in place of <code>&lt;token&gt;</code>:
      </p>
      <pre className="connect-cmd">
        <code>{`claude mcp add --transport http beetle-design ${url} --header "Authorization: Bearer <token>"`}</code>
      </pre>
      <p className="dim">
        This command saves the token in the agent’s configuration, so use a token with only the permissions the work
        needs and a short expiry.
      </p>
      <p className="dim">
        An agent without MCP uses the skill: it describes the same operations over the HTTP API, with a token.
      </p>
    </SetRow>
  );
}
