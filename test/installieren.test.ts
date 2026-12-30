import { expect, it } from 'vitest'
import { realApp } from '../src/web/install.ts'

it('eine echte App legen auf Android nur Chrome und Samsung Internet an', () => {
  const brands = (...names: string[]) => ({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) Chrome/140.0.0.0 Mobile Safari/537.36', userAgentData: { brands: names.map((brand) => ({ brand })) } })
  expect(realApp(brands('Not=A?Brand', 'Chromium', 'Google Chrome'))).toBe(true)
  expect(realApp({ userAgent: 'Mozilla/5.0 (Linux; Android 10; K) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36' })).toBe(true)
  for (const other of [brands('Chromium', 'Not=A?Brand'), brands('Chromium', 'Brave'), brands('Chromium', 'Microsoft Edge'), { userAgent: 'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Firefox/140.0' }]) expect(realApp(other)).toBe(false)
})
