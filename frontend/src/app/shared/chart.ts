import { Component, ElementRef, effect, input, viewChild } from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';

Chart.register(...registerables);
Chart.defaults.font.family = "'Public Sans', system-ui, sans-serif";
Chart.defaults.color = '#4a5468';

@Component({
  selector: 'app-chart',
  template: `<div class="chart-box" [style.height.px]="height()"><canvas #cv role="img" [attr.aria-label]="label()"></canvas></div>`,
})
export class ChartView {
  config = input.required<ChartConfiguration>();
  height = input(260);
  label = input('Chart');
  private cv = viewChild.required<ElementRef<HTMLCanvasElement>>('cv');
  private chart?: Chart;

  constructor() {
    effect(() => {
      const cfg = this.config();
      this.chart?.destroy();
      this.chart = new Chart(this.cv().nativeElement, {
        ...cfg,
        options: { responsive: true, maintainAspectRatio: false, ...(cfg.options || {}) },
      });
    });
  }

  ngOnDestroy() {
    this.chart?.destroy();
  }
}