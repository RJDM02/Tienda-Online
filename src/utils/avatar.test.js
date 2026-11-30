import { avatarSrc } from './avatar';

test.each(['icon1', 'icon2', 'icon3', 'icon4', 'img1', 'img2', 'img3', 'img4', 'img5', 'logo'])(
  'resolves the existing profile image %s', name => {
    expect(avatarSrc(name)).toBeTruthy();
  }
);

test.each([null, undefined, '', 'missing', '__proto__', 'constructor', '../icon1'])(
  'uses the Avatar fallback for an unknown image %s', name => {
    expect(avatarSrc(name)).toBeNull();
  }
);
