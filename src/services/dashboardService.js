function createDashboardService(repository) {
  return {
    async stats(tenantId) {
      const [total, byWidget, byGeo] = await Promise.all([
        repository.countSubmissions(tenantId),
        repository.statsByWidget(tenantId),
        repository.statsByGeo(tenantId),
      ]);
      return { total_submissions: total, by_widget: byWidget, by_geo: byGeo };
    },

    async submissions(tenantId, { widgetId } = {}) {
      return repository.listSubmissions(tenantId, { widgetId });
    },
  };
}

module.exports = { createDashboardService };
