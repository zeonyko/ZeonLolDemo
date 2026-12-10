import { useEffect, useState } from 'react'

export const MOBILE_QUERY = '(max-width: 820px)'

/** 窄屏（手机 / 竖屏平板）切成单面板布局 */
export function useIsMobile(query = MOBILE_QUERY) {
  const [mobile, setMobile] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  )

  useEffect(() => {
    const mq = window.matchMedia(query)
    const onChange = () => setMobile(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    window.addEventListener('resize', onChange)
    return () => {
      mq.removeEventListener('change', onChange)
      window.removeEventListener('resize', onChange)
    }
  }, [query])

  return mobile
}
