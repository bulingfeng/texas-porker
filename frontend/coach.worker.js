import { analyze } from "./review.js";
self.onmessage = ({ data }) => {
  for (const hand of data) self.postMessage(analyze(hand));
};
