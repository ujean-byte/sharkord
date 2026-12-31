import { expect, loginAs, test } from './fixtures';
import { INFINITE_SCROLL_CHANNEL } from './helpers/channels';
import { waitForNewestMockMessage } from './helpers/messages';
import {
  BOTTOM_THRESHOLD,
  messagesContainer,
  readScroll,
  waitForStableScroll
} from './helpers/scroll';

test.use({
  isMobile: true,
  hasTouch: true,
  viewport: { width: 390, height: 867 }
});

test('a slow drag past the bottom threshold survives a fractional list resize', async ({
  page,
  context
}) => {
  await loginAs(page, 'testowner', 'password123');
  await page.getByRole('button', { name: 'Open channel list' }).click();
  await page.getByRole('button', { name: INFINITE_SCROLL_CHANNEL }).click();
  await waitForNewestMockMessage(page);

  const container = messagesContainer(page);
  const session = await context.newCDPSession(page);
  let y = 210;

  const drag = async (steps: number) => {
    for (let i = 0; i < steps; i++) {
      y += 5;
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: 210, y }]
      });
    }
  };

  // start with integer group heights so the fractional change cannot round up a pixel
  await page.addStyleTag({ content: '.messages-group { height: 220px }' });
  await waitForStableScroll(container);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 210, y }]
  });
  await drag(18);
  await waitForStableScroll(container);

  const list = container.locator(':scope > div');
  const before = await readScroll(container);
  const initialBox = await list.boundingBox();

  expect(before.fromBottom).toBeGreaterThan(0);
  expect(before.fromBottom).toBeLessThan(BOTTOM_THRESHOLD);

  // simulate the subpixel resize when a messages-group becomes visible
  await page.addStyleTag({
    content: '.messages-group:last-child { height: 220.125px }'
  });
  await waitForStableScroll(container);

  const during = await readScroll(container);
  const resizedBox = await list.boundingBox();

  expect(resizedBox!.height).toBeGreaterThan(initialBox!.height);
  expect(during.scrollHeight).toBe(before.scrollHeight);
  expect(during.clientHeight).toBe(before.clientHeight);
  expect.soft(during.fromBottom).toBeCloseTo(before.fromBottom, 0);

  await drag(24);
  await waitForStableScroll(container);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: []
  });
  await waitForStableScroll(container);

  const after = await readScroll(container);

  expect(after.fromBottom).toBeGreaterThan(BOTTOM_THRESHOLD);
});
