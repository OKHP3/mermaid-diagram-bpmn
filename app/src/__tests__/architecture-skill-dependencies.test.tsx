// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Router } from 'wouter';
import { memoryLocation } from 'wouter/memory-location';
import { SKILLS } from '@/data/skills-registry';
import Architecture from '@/pages/Architecture';

afterEach(cleanup);

it('the Architecture page draws all 15 skills, and each one opens with the keyboard', () => {
  const { hook, history } = memoryLocation({ path: '/architecture', record: true });
  render(<Router hook={hook}><Architecture /></Router>);
  const diagram = screen.getByRole('group', { name: /skill dependency flow/i });
  const links = within(diagram).getAllByRole('link');
  expect(links).toHaveLength(SKILLS.length);
  expect(links.every(link => link.getAttribute('tabindex') === '0')).toBe(true);
  fireEvent.keyDown(links[0], { key: 'Enter' });
  expect(history.at(-1)).toBe(`/skills/${SKILLS[0].id}`);
});
