/* Runs one export job. The page sends its own script list so both always use the same engine and data. */
self.window = self;
self.onmessage = async ({ data }) => {
  try {
    self.importScripts(...data.scripts);
    self.postMessage({ progress: 0 });
    const result = await self.IrisExport.JOBS[data.job](data.args, (progress) => self.postMessage({ progress }));
    self.postMessage({ result }, [result.data]);
  } catch (e) {
    self.postMessage({ error: e.message || String(e) });
  }
};
