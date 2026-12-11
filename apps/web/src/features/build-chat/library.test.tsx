import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Offers } from '../scope-chat/Offers';
import { AllowanceStatus } from '../scope-chat/ScopeChat';
import { Bar } from './Bar';
import { CommandCard } from './command-card';
import { Composer } from './Composer';
import { JobRow } from './JobRow';
import { buildChatJob } from './test-fixtures';

// Core #2423: the build chat's controls are the UI library's components, so a library look change reaches them.
afterEach(() => cleanup());

describe('build chat on the UI library', () => {
  it('draws the builds summary as a library row with the library progress bar', () => {
    const onToggle = vi.fn();
    render(<Bar jobs={[buildChatJob({ progressPercent: 40 })]} expanded={false} onToggle={onToggle} />);
    const summary = screen.getByRole('button', { name: /in progress/ });
    expect(summary).toHaveClass('ogm-glass-row', 'ogm-glass-menu-item', 'build-chat-summary');
    expect(summary).toHaveAttribute('aria-expanded', 'false');
    expect(summary.querySelector('.ogm-glass-progress')).toHaveAttribute('aria-valuenow', '40');
    fireEvent.click(summary);
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it('draws a job as a library row and its queued actions as library buttons', () => {
    const job = buildChatJob({ state: 'queued', start: 'at_reset', progressPercent: 0 });
    render(
      <ul>
        <JobRow job={job} unitLabel="Minerals" onOpen={vi.fn()} onEdit={vi.fn()} onCancel={vi.fn()} />
      </ul>,
    );
    expect(screen.getByRole('button', { name: new RegExp(job.plan.title) })).toHaveClass('ogm-glass-menu-item');
    expect(document.querySelector('.build-chat-job .ogm-glass-progress')).not.toBeNull();
    for (const name of ['Edit', 'Cancel']) {
      expect(screen.getByRole('button', { name })).toHaveClass('ogm-glass-button', 'ogm-size-sm');
    }
  });

  it('draws the legacy composer from library controls without changing hold-to-talk', () => {
    const dictation = {
      pressStart: vi.fn(),
      pressEnd: vi.fn(),
      cancel: vi.fn(),
      on: () => () => undefined,
    };
    render(
      <Composer
        jobId="j_1"
        dictation={dictation}
        postText={vi.fn()}
        probeVoice={vi.fn().mockResolvedValue({ available: false })}
      />,
    );
    expect(screen.getByRole('textbox')).toHaveClass('ogm-glass-input');
    expect(screen.getByRole('button', { name: 'Attach files' })).toHaveClass('ogm-glass-orb');
    const talk = screen.getByRole('button', { name: 'Hold to talk' });
    expect(talk).toHaveClass('ogm-glass-orb');
    expect(screen.getByRole('button', { name: 'Send' })).toHaveClass('ogm-glass-button', 'ogm-tone-go');
    fireEvent.pointerDown(talk);
    expect(dictation.pressStart).toHaveBeenCalledOnce();
    fireEvent.pointerUp(talk);
    expect(dictation.pressEnd).toHaveBeenCalledOnce();
    fireEvent.keyDown(talk, { code: 'Space' });
    expect(dictation.pressStart).toHaveBeenCalledTimes(2);
    fireEvent.keyUp(talk, { code: 'Space' });
    expect(dictation.pressEnd).toHaveBeenCalledTimes(2);
  });

  it('answers a Command from library picture choices', () => {
    const onAnswer = vi.fn();
    render(
      <CommandCard
        message={{
          id: 'm1',
          command: {
            decision_id: 'd1',
            question: 'Which door?',
            blocking: false,
            status: 'open',
            recommend: 'red',
            options: [
              { id: 'red', label: 'Red door' },
              { id: 'blue', label: 'Blue door' },
            ],
          } as never,
        }}
        onAnswer={onAnswer}
      />,
    );
    const red = screen.getByRole('button', { name: 'Red door' });
    expect(red).toHaveClass('ogm-glass-choice', 'build-chat-option');
    expect(red).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(red);
    expect(onAnswer).toHaveBeenCalledWith('red');
  });

  it('offers the refusal choices and allowance retry as library buttons', () => {
    render(
      <>
        <Offers offers={['queue', 'ask_admin']} onChoose={vi.fn()} />
        <AllowanceStatus disabled={false} onTry={vi.fn()} />
      </>,
    );
    const offers = screen.getByRole('region', { name: 'Build options' });
    for (const button of within(offers).getAllByRole('button')) expect(button).toHaveClass('ogm-glass-button');
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveClass('ogm-glass-button');
  });
});
