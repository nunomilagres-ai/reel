/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      // Tokens do design system expostos ao Tailwind: as classes dizem a
      // intenção (bg-surface, text-muted) e mudam com o tema sozinhas.
      colors: {
        bg: 'var(--bg)',
        'bg-blur': 'var(--bg-blur)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        line: 'var(--border)',
        ink: 'var(--text)',
        muted: 'var(--text-2)',
        faint: 'var(--text-3)',
        accent: 'var(--accent)',
        'accent-solid': 'var(--accent-solid)',
        'accent-solid-hover': 'var(--accent-solid-hover)',
        'on-accent': 'var(--on-accent)',
        'accent-soft': 'var(--accent-soft)',
        'accent-ink': 'var(--accent-ink)',
        ok: 'var(--ok)',
        'ok-soft': 'var(--ok-soft)',
        'ok-line': 'var(--ok-line)',
        danger: 'var(--danger)',
        'danger-soft': 'var(--danger-soft)',
        'danger-line': 'var(--danger-line)',
        overlay: 'var(--overlay)',
        stage: 'var(--stage)',
        'stage-ink': 'var(--stage-ink)',
        'stage-ink-2': 'var(--stage-ink-2)',
        'stage-scrim': 'var(--stage-scrim)',
        'stage-btn': 'var(--stage-btn)',
        'stage-btn-hover': 'var(--stage-btn-hover)',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      animation: {
        'fade-in': 'fadeIn 0.18s ease both',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
      },
    },
  },
  plugins: [],
}
