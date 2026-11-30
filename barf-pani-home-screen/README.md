# BARF-PANI Home Screen (React + TypeScript)

This package contains a responsive welcome screen using the generated BARF-PANI artwork. The artwork includes the visual button graphics; two transparent, accessible HTML buttons are positioned over them so they can be connected to real app navigation.

## Install

Copy `src/BarfPaniHomeScreen.tsx` and `src/BarfPaniHomeScreen.css` into your React + TypeScript project.

Copy `src/assets/barf-pani-home.webp` to:

```text
public/images/barf-pani-home.webp
```

## Use

```tsx
import BarfPaniHomeScreen from './BarfPaniHomeScreen';

export default function App() {
  return (
    <BarfPaniHomeScreen
      onPlayAsGuest={() => {
        // Navigate to guest flow / matchmaking.
        console.log('Play as Guest');
      }}
      onLoginRegister={() => {
        // Navigate to login / registration screen.
        console.log('Login / Register');
      }}
    />
  );
}
```

Replace the `console.log` calls with your router navigation or authentication flow. The component does not implement authentication or matchmaking itself.
