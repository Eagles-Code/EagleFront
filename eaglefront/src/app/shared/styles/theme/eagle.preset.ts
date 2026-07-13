import { definePreset } from '@primeuix/themes';
import Nora from '@primeuix/themes/nora';

/**
 * Eagle ERP theme — single source of color values for the design system.
 * All app SCSS must consume `var(--p-*)` (or legacy aliases that point at them).
 */
export const EaglePreset = definePreset(Nora, {
  primitive: {
    borderRadius: {
      none: '0',
      xs: '0.125rem',
      sm: '0.25rem',
      md: '0.375rem',
      lg: '0.5rem',
      xl: '0.75rem',
    },
    /* Eagle navy — brand primary scale (50 lightest → 950 darkest) */
    eagle: {
      50: '#eef3fb',
      100: '#d6e3ff',
      200: '#adc7f7',
      300: '#86a0cd',
      400: '#5a7aad',
      500: '#455f88',
      600: '#2d476f',
      700: '#1a365d',
      800: '#002045',
      900: '#001b3c',
      950: '#001019',
    },
  },
  semantic: {
    transitionDuration: '0.2s',
    focusRing: {
      width: '3px',
      style: 'solid',
      color: '{primary.color}',
      offset: '0',
      shadow: 'none',
    },
    primary: {
      50: '{eagle.50}',
      100: '{eagle.100}',
      200: '{eagle.200}',
      300: '{eagle.300}',
      400: '{eagle.400}',
      500: '{eagle.500}',
      600: '{eagle.600}',
      700: '{eagle.700}',
      800: '{eagle.800}',
      900: '{eagle.900}',
      950: '{eagle.950}',
    },
    formField: {
      paddingX: '1rem',
      paddingY: '0.625rem',
      sm: {
        fontSize: '0.875rem',
        paddingX: '0.5rem',
        paddingY: '0.5rem',
      },
      lg: {
        fontSize: '1.125rem',
        paddingX: '1rem',
        paddingY: '0.75rem',
      },
      borderRadius: '{border.radius.sm}',
      focusRing: {
        width: '0',
        style: 'none',
        color: 'transparent',
        offset: '0',
        shadow: '0 0 0 3px color-mix(in srgb, {primary.color} 18%, transparent)',
      },
    },
    colorScheme: {
      light: {
        surface: {
          0: '#ffffff',
          50: '#f7fafc',
          100: '#f1f4f6',
          200: '#ebeef0',
          300: '#e5e9eb',
          400: '#e0e3e5',
          500: '#c4c6cf',
          600: '#74777f',
          700: '#43474e',
          800: '#2d3133',
          900: '#181c1e',
          950: '#0f1214',
        },
        primary: {
          color: '{eagle.800}',
          contrastColor: '#ffffff',
          hoverColor: '{eagle.900}',
          activeColor: '{eagle.950}',
        },
        highlight: {
          background: '{eagle.100}',
          focusBackground: '{eagle.200}',
          color: '{eagle.900}',
          focusColor: '{eagle.950}',
        },
        formField: {
          background: '{surface.100}',
          disabledBackground: '{surface.400}',
          filledBackground: '{surface.100}',
          filledHoverBackground: '{surface.100}',
          filledFocusBackground: '{surface.0}',
          borderColor: '{surface.500}',
          hoverBorderColor: '{eagle.500}',
          focusBorderColor: '{eagle.800}',
          invalidBorderColor: '{red.600}',
          color: '{surface.900}',
          disabledColor: '{surface.600}',
          placeholderColor: '{surface.700}',
          invalidPlaceholderColor: '{red.700}',
          floatLabelColor: '{surface.700}',
          floatLabelFocusColor: '{primary.color}',
          floatLabelActiveColor: '{surface.700}',
          floatLabelInvalidColor: '{form.field.invalid.placeholder.color}',
          iconColor: '{surface.900}',
          shadow: 'none',
        },
        text: {
          color: '{surface.900}',
          hoverColor: '{surface.950}',
          mutedColor: '{surface.700}',
          hoverMutedColor: '{surface.800}',
        },
        content: {
          background: '{surface.0}',
          hoverBackground: '{surface.100}',
          borderColor: '#edf2f7',
          color: '{text.color}',
          hoverColor: '{text.hover.color}',
        },
      },
      dark: {
        surface: {
          0: '#ffffff',
          50: '#353a40',
          100: '#2d3136',
          200: '#252a2f',
          300: '#1f2328',
          400: '#1a1e22',
          500: '#43474e',
          600: '#8e9199',
          700: '#c4c6cf',
          800: '#eef1f3',
          900: '#121418',
          950: '#0a0b0d',
        },
        primary: {
          color: '{eagle.200}',
          contrastColor: '{eagle.900}',
          hoverColor: '{eagle.100}',
          activeColor: '{eagle.50}',
        },
        highlight: {
          background: 'color-mix(in srgb, {eagle.200} 24%, transparent)',
          focusBackground: 'color-mix(in srgb, {eagle.200} 36%, transparent)',
          color: '{eagle.100}',
          focusColor: '{eagle.50}',
        },
        formField: {
          background: '{surface.300}',
          disabledBackground: '{surface.50}',
          filledBackground: '{surface.300}',
          filledHoverBackground: '{surface.300}',
          filledFocusBackground: '{surface.400}',
          borderColor: '{surface.500}',
          hoverBorderColor: '{eagle.400}',
          focusBorderColor: '{eagle.200}',
          invalidBorderColor: '{red.400}',
          color: '{surface.800}',
          disabledColor: '{surface.600}',
          placeholderColor: '{surface.600}',
          invalidPlaceholderColor: '{red.400}',
          floatLabelColor: '{surface.600}',
          floatLabelFocusColor: '{primary.color}',
          floatLabelActiveColor: '{surface.600}',
          floatLabelInvalidColor: '{form.field.invalid.placeholder.color}',
          iconColor: '{surface.800}',
          shadow: 'none',
        },
        text: {
          color: '{surface.800}',
          hoverColor: '{surface.0}',
          mutedColor: '{surface.700}',
          hoverMutedColor: '{surface.800}',
        },
        content: {
          background: '{surface.400}',
          hoverBackground: '{surface.300}',
          borderColor: '{surface.500}',
          color: '{text.color}',
          hoverColor: '{text.hover.color}',
        },
      },
    },
  },
  /**
   * Extended tokens become `--p-eagle-*` CSS variables.
   * Semantic success / info / warning / danger for the ERP design system.
   */
  extend: {
    eagle: {
      success: {
        color: '{green.800}',
        contrastColor: '#ffffff',
        container: '{green.100}',
        onContainer: '{green.900}',
      },
      info: {
        color: '{sky.800}',
        contrastColor: '#ffffff',
        container: '{sky.100}',
        onContainer: '{sky.950}',
      },
      warning: {
        color: '{orange.700}',
        contrastColor: '#ffffff',
        container: '{orange.100}',
        onContainer: '{orange.950}',
      },
      danger: {
        color: '{red.700}',
        contrastColor: '#ffffff',
        container: '{red.100}',
        onContainer: '{red.950}',
      },
      elevation: {
        1: '0 1px 3px color-mix(in srgb, {eagle.800} 8%, transparent)',
        2: '0 4px 12px color-mix(in srgb, {eagle.800} 12%, transparent)',
        3: '0 8px 24px color-mix(in srgb, {eagle.800} 16%, transparent)',
      },
      elevationDark: {
        1: '0 1px 3px rgb(0 0 0 / 0.25)',
        2: '0 4px 12px rgb(0 0 0 / 0.35)',
        3: '0 8px 24px rgb(0 0 0 / 0.45)',
      },
    },
  },
  css: ({ dt }) => `
    :root,
    [data-theme='light'] {
      --p-eagle-shadow-1: ${dt('eagle.elevation.1')};
      --p-eagle-shadow-2: ${dt('eagle.elevation.2')};
      --p-eagle-shadow-3: ${dt('eagle.elevation.3')};
    }
    [data-theme='dark'] {
      --p-eagle-shadow-1: ${dt('eagle.elevationDark.1')};
      --p-eagle-shadow-2: ${dt('eagle.elevationDark.2')};
      --p-eagle-shadow-3: ${dt('eagle.elevationDark.3')};
    }
  `,
});
