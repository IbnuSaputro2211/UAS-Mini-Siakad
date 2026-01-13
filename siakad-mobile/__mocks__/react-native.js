module.exports = {
  Alert: {
    alert: jest.fn(),
  },
  Platform: {
    OS: 'ios',
  },
  // minimal view/text components if needed by other tests
  View: () => null,
  Text: () => null,
};
