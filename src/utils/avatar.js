import icon1 from '../assets/icon1.png';
import icon2 from '../assets/icon2.png';
import icon3 from '../assets/icon3.png';
import icon4 from '../assets/icon4.png';
import img1 from '../assets/img1.png';
import img2 from '../assets/img2.png';
import img3 from '../assets/img3.png';
import img4 from '../assets/img4.png';
import img5 from '../assets/img5.png';
import logo from '../assets/logo.png';

const avatars = { icon1, icon2, icon3, icon4, img1, img2, img3, img4, img5, logo };

export function avatarSrc(name) {
  return Object.prototype.hasOwnProperty.call(avatars, name) ? avatars[name] : null;
}
