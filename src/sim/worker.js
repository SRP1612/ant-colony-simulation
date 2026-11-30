/* Module worker entry: the simulation on its own thread (see host.js for the loop and the messages). */
import {startHost} from './host.js';
startHost(self);
