import { extendTheme } from 'native-base';

export const colors = {
  background: {
    start: '#141516',
    end: '#141516',
  },
  neon: {
    primary: '#DCC39A',
    pink: '#FF5CAA',
    blue: '#5EA9FF',
    orange: '#FFB86B',
  },
  card: '#202123',
  cardActive: 'rgba(220,195,154,0.12)',
  text: '#E6D8C2',
  muted: '#A6A6A6',
  success: '#8FBC9E',
};

export const theme = extendTheme({
  colors: {
    primary: {
      50: '#FAF6EF',
      100: '#F3EADC',
      200: '#EADBC2',
      300: '#E2CEAE',
      400: '#DCC39A',
      500: '#DCC39A',
      600: '#B39A72',
      700: '#897350',
      800: '#5F4D34',
      900: '#35291B',
    },
    neonPink: {
      500: '#FF5CAA',
    },
    neonBlue: {
      500: '#5EA9FF',
    },
    neonOrange: {
      500: '#FFB86B',
    },
  },
  config: {
    initialColorMode: 'dark',
  },
  components: {
    Button: {
      defaultProps: {
        rounded: 'xl',
      },
      variants: {
        neon: {
          bg: 'primary.500',
          _pressed: {
            bg: 'primary.600',
            transform: [{ scale: 0.98 }],
          },
          _text: {
            color: 'black',
            fontWeight: 'bold',
          },
        },
      },
    },
  },
});

export const animations = {
  duration: {
    fast: 350,
    normal: 500,
    slow: 600,
  },
  easing: [0.2, 0.8, 0.2, 1],
};
