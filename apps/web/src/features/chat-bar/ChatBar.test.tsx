import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { markSeen, useThreadStore } from '../executor-thread/thread';
import { ChatBar } from './ChatBar';

afterEach(() => {
  cleanup();
  localStorage.clear();
  useThreadStore.setState({ open: false, owner: undefined, journal: [], queued: [], local: [], loaded: false });
});

it('opens the existing conversation from its newest line', () => {
  useThreadStore.setState({
    open: false,
    owner: 'owner',
    loaded: true,
    journal: [{ id: '1', pos: 1, role: 'executor', text: 'Ready for review', attachments: [] }],
  });
  render(<ChatBar creatorId="owner" />);
  expect(screen.getByText('Ready for review')).toBeTruthy();
  fireEvent.click(screen.getByText('Ready for review'));
  expect(useThreadStore.getState().open).toBe(true);
});

it('enters point mode and can cancel it', () => {
  render(<ChatBar creatorId="owner" />);
  fireEvent.click(screen.getByRole('button', { name: 'Point at something' }));
  expect(screen.getByRole('button', { name: 'Comment on this' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel pointing' }));
  expect(screen.getByRole('button', { name: 'Point at something' })).toBeTruthy();
});

it('shows the unread reply count', () => {
  markSeen('owner', 1);
  useThreadStore.setState({
    open: false,
    owner: 'owner',
    loaded: true,
    journal: [{ id: '2', pos: 2, role: 'executor', text: 'New reply', attachments: [] }],
  });
  render(<ChatBar creatorId="owner" />);
  expect(
    screen.getAllByRole('button', { name: 'Open the Executor chat' })[0]?.querySelector('.ogm-glass-badge'),
  ).toHaveTextContent('1');
});
