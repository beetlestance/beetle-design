/* The "Connect an agent" row, on Installation's General and on one's own Tokens page: the MCP
   address to copy, the command for Claude Code, a token for where no browser can be used, and the
   skill download for agents without MCP. */
import { useState, type ReactNode } from 'react';
import { useProgramOrigin } from '../app/account.js';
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
  const url = `${useProgramOrigin(origin)}/mcp`;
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
      <p className="dim">Add the address alone; the agent then asks you to approve it in the browser:</p>
      <pre className="connect-cmd">
        <code>{`claude mcp add --transport http beetle-design ${url}`}</code>
      </pre>
      <p className="dim">
        Where no browser can be used, use a token instead. {createToken} and add{' '}
        <code>--header &quot;Authorization: Bearer &lt;token&gt;&quot;</code>. That saves the token in the agent’s
        configuration, so give it only the permissions the work needs and a short expiry.
      </p>
      <p className="dim">
        An agent without MCP uses the skill: it describes the same operations over the HTTP API, with a token.
      </p>
    </SetRow>
  );
}
