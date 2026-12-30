/* The checks of the components with a sample, each drawn on its own page: the Checks view runs them
   beside the screens' and lists them under Components. */
import { useMemo } from 'react';
import { withBoards } from './boards.js';
import { CheckRunner } from './CheckRunner.js';
import { everyJob } from './checkJobs.js';
import { checkProblems, type CheckProblem } from './checkProblems.js';
import { recall, resultOf, useResults } from './checkStore.js';
import type { Design } from './model.js';
import { useKeptChanges } from './results.js';
import { findingsOf } from './findings.js';
import { boardsOf } from './sampleBoards.js';

/** A sample's page draws from checked markup: its load is learnt by checking it, not before. */
const NOTHING_LOADED = { combos: [], results: new Map() };

export function useComponentChecks(design: Design) {
  const checked = useMemo(() => withBoards(design, boardsOf(design)), [design]);
  const jobs = useMemo(() => everyJob(checked), [checked]);
  const kept = useKeptChanges(design.project, 'checks');
  useMemo(() => recall(checked, jobs), [checked, jobs, kept]);
  const results = useResults(design.versionId);
  const plan = { jobs, results, findings: findingsOf(jobs, results) };
  const problems: CheckProblem[] = checkProblems(checked, plan, NOTHING_LOADED);
  return {
    design: checked,
    results,
    problems,
    pages: checked.screens.length,
    finished: jobs.every((job) => resultOf(results, job)),
    runner: <CheckRunner design={checked} jobs={jobs} />,
  };
}
