// Model Status Guards - Prevent development models from appearing in statistics
import type { ComputerModel } from '@/types/ComputerModel';

export class ModelStatusGuard {
  /**
   * Filter out development models from sales statistics
   */
  static getMarketRelevantModels(models: ComputerModel[]): ComputerModel[] {
    return models.filter(model => model.status === 'released');
  }

  /**
   * Filter models for revenue calculations
   */
  static getRevenueModels(models: ComputerModel[]): ComputerModel[] {
    return models.filter(model => 
      model.status === 'released' || model.status === 'discontinued'
    );
  }

  /**
   * Filter models for sales statistics
   */
  static getSalesModels(models: ComputerModel[]): ComputerModel[] {
    return this.getRevenueModels(models);
  }

  /**
   * Calculate total revenue excluding development models
   */
  static calculateTotalRevenue(models: ComputerModel[]): number {
    return this.getRevenueModels(models)
      .reduce((sum, model) => sum + (model.lifetimeRevenue ?? model.unitsSold * model.price), 0);
  }

  /**
   * Calculate total units sold excluding development models
   */
  static calculateTotalUnitsSold(models: ComputerModel[]): number {
    return this.getSalesModels(models)
      .reduce((sum, model) => sum + model.unitsSold, 0);
  }

  /**
   * Get development models for development tracking
   */
  static getDevelopmentModels(models: ComputerModel[]): ComputerModel[] {
    return models.filter(model => model.status === 'development');
  }
}