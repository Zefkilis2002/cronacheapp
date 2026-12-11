import React, { StrictMode, useState } from 'react';
import { act, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { useProject } from './useProject';
import * as store from '../utils/projectStore';
import { getActiveProject } from '../utils/activeProject';

jest.mock('../utils/projectStore', () => ({
  isStoreAvailable: () => true,
  getDraft: jest.fn(), putDraft: jest.fn(), getProject: jest.fn(), putProject: jest.fn(), newId: () => 'nuovo',
}));

const Editor = () => {
  const [title, setTitle] = useState('TEMPLATE');
  useProject('test', { title: [title, setTitle] });
  return <input aria-label="titolo" value={title} onChange={event => setTitle(event.target.value)} />;
};

const type = value => fireEvent.change(screen.getByLabelText('titolo'), { target: { value } });
const settle = ms => act(async () => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  store.getDraft.mockReset().mockResolvedValue(undefined);
  store.getProject.mockReset();
  store.putDraft.mockReset().mockResolvedValue();
  window.history.replaceState(null, '', '/test');
});
afterEach(() => jest.useRealTimers());

test('restores the draft after reopening the editor', async () => {
  store.getDraft.mockResolvedValue({ editor: 'test', data: { title: 'BOZZA' } });
  render(<StrictMode><Editor /></StrictMode>);
  await waitFor(() => expect(screen.getByLabelText('titolo')).toHaveValue('BOZZA'));
});

test('autosaves once after typing stops', async () => {
  render(<Editor />);
  await settle(0);
  type('A');
  type('AB');
  await settle(800);
  expect(store.putDraft).toHaveBeenCalledTimes(1);
  expect(store.putDraft.mock.calls[0][0]).toMatchObject({ editor: 'test', data: { title: 'AB' } });
});

test('saves pending changes when the editor is closed', async () => {
  const view = render(<Editor />);
  await settle(0);
  type('USCITA');
  await act(async () => view.unmount());
  expect(store.putDraft.mock.calls[0][0].data).toEqual({ title: 'USCITA' });
});

test('undo and redo walk through the history', async () => {
  render(<Editor />);
  await settle(0);
  type('UNO');
  await settle(500);
  type('DUE');
  await settle(500);
  await act(async () => getActiveProject().undo());
  expect(screen.getByLabelText('titolo')).toHaveValue('UNO');
  await act(async () => getActiveProject().undo());
  expect(screen.getByLabelText('titolo')).toHaveValue('TEMPLATE');
  await act(async () => getActiveProject().redo());
  expect(screen.getByLabelText('titolo')).toHaveValue('UNO');
});

test('opening a saved project keeps the previous draft one undo away', async () => {
  window.history.replaceState(null, '', '/test?project=abc');
  store.getDraft.mockResolvedValue({ editor: 'test', data: { title: 'IN CORSO' } });
  store.getProject.mockResolvedValue({ id: 'abc', editor: 'test', data: { title: 'SALVATO' } });
  render(<Editor />);
  await waitFor(() => expect(screen.getByLabelText('titolo')).toHaveValue('SALVATO'));
  expect(window.location.search).toBe('');
  await act(async () => getActiveProject().undo());
  expect(screen.getByLabelText('titolo')).toHaveValue('IN CORSO');
});

test('an incompatible import is refused and leaves the editor untouched', async () => {
  render(<Editor />);
  await settle(0);
  expect(() => getActiveProject().importDocument('{"app":"cronacheapp","schema":1,"editor":"test","data":{"x":1}}')).toThrow('compatibili');
  expect(screen.getByLabelText('titolo')).toHaveValue('TEMPLATE');
});

test('a data link opened while the editor is on screen is applied and undoable', async () => {
  render(<Editor />);
  await settle(0);
  const data = btoa(JSON.stringify({ title: 'DA LINK' })).replace(/=+$/, '');
  window.history.replaceState(null, '', `/test#data=${data}`);
  await act(async () => { window.dispatchEvent(new Event('hashchange')); });
  expect(screen.getByLabelText('titolo')).toHaveValue('DA LINK');
  expect(window.location.hash).toBe('');
  await act(async () => getActiveProject().undo());
  expect(screen.getByLabelText('titolo')).toHaveValue('TEMPLATE');
});

test('i salvataggi della bozza vanno in fila e l\'ultimo scritto è il più recente', async () => {
  let finishFirst;
  store.putDraft.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
  render(<Editor />);
  await settle(0);
  type('A');
  await settle(800);
  expect(store.putDraft).toHaveBeenCalledTimes(1);
  type('AB');
  await settle(800);
  // Il secondo salvataggio aspetta che il primo abbia finito di scrivere.
  expect(store.putDraft).toHaveBeenCalledTimes(1);
  await act(async () => { finishFirst(); });
  await waitFor(() => expect(store.putDraft).toHaveBeenCalledTimes(2));
  expect(store.putDraft.mock.calls[1][0].data).toEqual({ title: 'AB' });
});
