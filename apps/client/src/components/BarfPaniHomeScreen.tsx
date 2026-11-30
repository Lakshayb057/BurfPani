import './BarfPaniHomeScreen.css';

export interface BarfPaniHomeScreenProps {
  onPlayAsGuest: () => void;
  onLoginRegister: () => void;
}

/**
 * Full-screen BARF-PANI welcome screen.
 * The artwork supplies the visual button designs; transparent, accessible
 * HTML buttons sit over them so the actions remain real and keyboard-accessible.
 */
export default function BarfPaniHomeScreen({
  onPlayAsGuest,
  onLoginRegister,
}: BarfPaniHomeScreenProps) {
  return (
    <main className="barf-pani-home" aria-label="BARF-PANI welcome screen">
      <div className="barf-pani-home__stage">
        <img
          className="barf-pani-home__artwork"
          src="/images/barf-pani-home.webp"
          alt="BARF-PANI game mascots in a colorful multiplayer arena"
          draggable={false}
        />

        <div className="barf-pani-home__actions" aria-label="Get started">
          <button
            className="barf-pani-home__hit-area barf-pani-home__hit-area--guest"
            type="button"
            onClick={onPlayAsGuest}
            aria-label="Play as Guest"
          >
            <span className="sr-only">Play as Guest</span>
          </button>
          <button
            className="barf-pani-home__hit-area barf-pani-home__hit-area--login"
            type="button"
            onClick={onLoginRegister}
            aria-label="Login or Register"
          >
            <span className="sr-only">Login / Register</span>
          </button>
        </div>
      </div>
    </main>
  );
}
