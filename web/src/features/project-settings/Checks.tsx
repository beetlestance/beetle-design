/* The Checks tab: the largest text Break UI tries, saved as it is picked, and the design's own
   right to left, which is only read. */
import { Segment } from '../../components/Segment.js';
import { SetRow } from '../../components/SetRow.js';
import { problemOf } from '../installation/member-data.js';
import { useSettingsChange, type ProjectSettings } from './data.js';

type Size = ProjectSettings['largestText'];
const SIZES: readonly Size[] = [100, 130, 150, 200];

const asks = 'WCAG 2.2 asks that text can be enlarged to 200\u00a0%.';
const drawn = (how: string) => `Break UI also draws every screen with its text ${how}. ${asks}`;

const SAYS: Record<Size, string> = {
  100: 'Break UI does not try larger text.',
  130: drawn('30\u00a0% larger'),
  150: drawn('50\u00a0% larger'),
  200: drawn('twice as large'),
};

const said = (size: Size) => `${size}\u00a0%`;

interface Props {
  project: string;
  settings: ProjectSettings;
  /** Whether this person may change the setting; else it is said in words. */
  change: boolean;
}

export function Checks({ project, settings, change }: Props) {
  const save = useSettingsChange(project);
  // The pick shows at once; where saving fails, the saved value returns.
  const size = (save.isPending ? save.variables.largestText : undefined) ?? settings.largestText;
  const pick = (next: Size) => {
    if (!save.isPending && next !== settings.largestText) save.mutate({ largestText: next });
  };
  return (
    <>
      {save.error && (
        <p className="up-problem" role="alert">
          Not saved: {problemOf(save.error)}
        </p>
      )}
      <div className="hp-list settings">
        <SetRow label="Largest text">
          {change ? (
            <Segment
              tray
              label="Largest text"
              choices={SIZES.map((one) => ({
                key: String(one),
                label: said(one),
                title: said(one),
                pressed: one === size,
                onPick: () => pick(one),
              }))}
            />
          ) : (
            said(size)
          )}
          <p className="dim">{SAYS[size]}</p>
        </SetRow>
        <SetRow label="Right to left">
          {settings.design?.rtl ? 'On' : 'Off'}
          <p className="dim">Set in the design's own files, because approvals depend on it.</p>
        </SetRow>
      </div>
    </>
  );
}
