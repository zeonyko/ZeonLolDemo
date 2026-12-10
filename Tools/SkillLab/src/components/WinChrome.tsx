/** Windows 风格窗口按钮：最小化 / 最大化 / 还原 / 关闭 */

type Kind = 'min' | 'max' | 'restore' | 'close'

interface Props {
  kind: Kind
  title?: string
  onClick: () => void
  className?: string
}

const TITLES: Record<Kind, string> = {
  min: '最小化',
  max: '最大化',
  restore: '向下还原',
  close: '关闭',
}

export function WinChromeButton({ kind, title, onClick, className }: Props) {
  return (
    <button
      type="button"
      className={`win-chrome-btn win-${kind}${className ? ` ${className}` : ''}`}
      title={title ?? TITLES[kind]}
      aria-label={title ?? TITLES[kind]}
      onClick={onClick}
    >
      <span className="win-chrome-glyph" aria-hidden />
    </button>
  )
}
