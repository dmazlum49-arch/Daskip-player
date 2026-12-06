// Apple rejects TVVLCKit/MobileVLCKit binaries that still contain bitcode (ITMS-90482).
// This adds a Podfile post_install step that strips bitcode from the VLC frameworks.
const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('expo/config-plugins');

const MARK = '# daskip: strip VLC bitcode';
const SNIPPET = `
    ${MARK}
    bitcode_strip = \`xcrun --find bitcode_strip\`.strip
    Dir.glob(File.join(__dir__, 'Pods', '{TVVLCKit,MobileVLCKit}', '**', '*.framework', '{TVVLCKit,MobileVLCKit}')).each do |bin|
      next unless File.file?(bin)
      system(bitcode_strip, bin, '-r', '-o', bin)
      Pod::UI.puts "[DASKIP] bitcode stripped: #{bin}"
    end
`;

module.exports = function withStripVlcBitcode(config) {
  return withDangerousMod(config, [
    'ios',
    async (cfg) => {
      const file = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
      let src = fs.readFileSync(file, 'utf8');
      if (!src.includes(MARK)) {
        src = src.replace(/post_install do \|installer\|\n/, (m) => m + SNIPPET);
        if (!src.includes(MARK)) throw new Error('withStripVlcBitcode: post_install block not found in Podfile');
        fs.writeFileSync(file, src);
      }
      return cfg;
    },
  ]);
};
