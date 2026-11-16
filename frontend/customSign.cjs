// Dummy signing script - skips code signing for unsigned builds
module.exports = async function(configuration) {
  console.log('Skipping code signing for unsigned build');
};
