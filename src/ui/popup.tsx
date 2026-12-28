import { App } from './app/App';
import { mount } from './mount';
import { applySavedTheme } from './theme';

applySavedTheme();
mount(<App />);
