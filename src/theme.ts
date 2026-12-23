import { createSystem, defaultConfig, defineConfig } from '@chakra-ui/react'

const config = defineConfig({
  globalCss: {
    'html, body, #root': {
      minHeight: '100%',
    },
    html: {
      scrollBehavior: 'smooth',
    },
    body: {
      bg: 'bg',
      color: 'fg',
      fontFamily: 'body',
      fontSize: '15px',
      lineHeight: 1.6,
      textRendering: 'optimizeLegibility',
    },
    '::selection': {
      bg: 'teal.200',
      color: 'teal.950',
    },
    '*': {
      scrollbarWidth: 'thin',
      scrollbarColor: 'var(--chakra-colors-border-emphasized) transparent',
    },
    'button, [role="button"], a': {
      WebkitTapHighlightColor: 'transparent',
    },
    'input[type="date"]::-webkit-calendar-picker-indicator': {
      opacity: 0.55,
      cursor: 'pointer',
    },
    ':focus-visible': {
      outlineColor: 'teal.500',
    },
  },
  theme: {
    tokens: {
      fonts: {
        heading: { value: "'Newsreader Variable', 'Iowan Old Style', Georgia, serif" },
        body: { value: "'DM Sans Variable', 'Segoe UI', system-ui, sans-serif" },
      },
      colors: {
        teal: {
          50: { value: '#F1F6F3' },
          100: { value: '#DFEBE5' },
          200: { value: '#C2D8CE' },
          300: { value: '#9ABDAE' },
          400: { value: '#6F9C8B' },
          500: { value: '#4F7F6E' },
          600: { value: '#3B6658' },
          700: { value: '#2F5247' },
          800: { value: '#284239' },
          900: { value: '#22362F' },
          950: { value: '#11201B' },
        },
        orange: {
          50: { value: '#FCF6EA' },
          100: { value: '#F8E9CC' },
          200: { value: '#F0D299' },
          300: { value: '#E5B766' },
          400: { value: '#DB9E45' },
          500: { value: '#C6852F' },
          600: { value: '#A96A1F' },
          700: { value: '#874F1A' },
          800: { value: '#6C3D19' },
          900: { value: '#563016' },
          950: { value: '#301807' },
        },
      },
      shadows: {
        card: { value: '0 1px 2px rgba(20, 32, 26, 0.04), 0 8px 24px -16px rgba(20, 32, 26, 0.16)' },
        lift: { value: '0 2px 4px rgba(20, 32, 26, 0.05), 0 18px 40px -22px rgba(20, 32, 26, 0.28)' },
      },
    },
    semanticTokens: {
      colors: {
        bg: {
          DEFAULT: { value: { _light: '#F7F5F0', _dark: '#101311' } },
          subtle: { value: { _light: '#F1EEE7', _dark: '#151916' } },
          muted: { value: { _light: '#EAE6DD', _dark: '#1B201C' } },
          emphasized: { value: { _light: '#DED9CD', _dark: '#262C27' } },
          panel: { value: { _light: '#FFFEFB', _dark: '#151916' } },
          inverted: { value: { _light: '#1F2621', _dark: '#ECEAE3' } },
          error: { value: { _light: '#FDF1EE', _dark: '#2B1714' } },
          warning: { value: { _light: '#FCF5E8', _dark: '#2A2011' } },
          success: { value: { _light: '#EEF6F1', _dark: '#13231C' } },
          info: { value: { _light: '#EEF3F7', _dark: '#15212A' } },
        },
        fg: {
          DEFAULT: { value: { _light: '#1F2621', _dark: '#ECEAE3' } },
          muted: { value: { _light: '#5E665F', _dark: '#A8AFA7' } },
          subtle: { value: { _light: '#858C84', _dark: '#7D857D' } },
          inverted: { value: { _light: '#F7F5F0', _dark: '#101311' } },
          error: { value: { _light: '#B23B2B', _dark: '#F09485' } },
          warning: { value: { _light: '#996417', _dark: '#E5B766' } },
          success: { value: { _light: '#2F6B52', _dark: '#8DC8AC' } },
          info: { value: { _light: '#3B637F', _dark: '#9AC2DB' } },
        },
        border: {
          DEFAULT: { value: { _light: '#E3DED4', _dark: '#2A302B' } },
          muted: { value: { _light: '#ECE8E0', _dark: '#212621' } },
          subtle: { value: { _light: '#F2EFE9', _dark: '#191D1A' } },
          emphasized: { value: { _light: '#CFC8BA', _dark: '#3D453E' } },
          inverted: { value: { _light: '#2B332D', _dark: '#DAD6CD' } },
        },
      },
    },
  },
})

export const system = createSystem(defaultConfig, config)
