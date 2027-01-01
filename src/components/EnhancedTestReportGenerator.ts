import { type TestResult } from "./TestReport";
import { TestScoringMatrix, NO_GPU_TEST_PENALTY, NO_SOUND_TEST_PENALTY } from "@/services/TestScoringMatrix";
import { EconomyModel } from './EconomyModel';

export class EnhancedTestReportGenerator {
  
  static generateTestReport(model: any, year: number, quarter: number = 1): TestResult {
    // Era-relative scoring: judge components against the era's best available
    // hardware so a top-of-1983 build doesn't get rated against late-80s gear.
    TestScoringMatrix.setEraContext(year, quarter);

    // Use enhanced scoring matrix for accurate component evaluation
    const cpuScores = {
      gaming: TestScoringMatrix.evaluateCPU(model.cpu, 'gaming'),
      business: TestScoringMatrix.evaluateCPU(model.cpu, 'business'),
      workstation: TestScoringMatrix.evaluateCPU(model.cpu, 'workstation')
    };

    const gpuScores = {
      gaming: TestScoringMatrix.evaluateGPU(model.gpu, 'gaming'),
      business: TestScoringMatrix.evaluateGPU(model.gpu, 'business'),
      workstation: TestScoringMatrix.evaluateGPU(model.gpu, 'workstation')
    };

    const ramScores = {
      gaming: TestScoringMatrix.evaluateRAM(model.ram, 'gaming'),
      business: TestScoringMatrix.evaluateRAM(model.ram, 'business'),
      workstation: TestScoringMatrix.evaluateRAM(model.ram, 'workstation')
    };

    const soundScores = {
      gaming: TestScoringMatrix.evaluateSound(model.sound, 'gaming'),
      business: TestScoringMatrix.evaluateSound(model.sound, 'business'),
      workstation: TestScoringMatrix.evaluateSound(model.sound, 'workstation')
    };

    // Calculate category scores
    const gamingScore = TestScoringMatrix.adjustGamingScoreForStorage(TestScoringMatrix.calculateCategoryScore(
      cpuScores.gaming, gpuScores.gaming, ramScores.gaming, soundScores.gaming, 'gaming'
    ), model.accessories, year);

    const businessScore = TestScoringMatrix.calculateCategoryScore(
      cpuScores.business, gpuScores.business, ramScores.business, soundScores.business, 'business'
    );

    const workstationScore = year >= 1987 ? TestScoringMatrix.calculateCategoryScore(
      cpuScores.workstation, gpuScores.workstation, ramScores.workstation, soundScores.workstation, 'workstation'
    ) : 0;

    // Enhanced compatibility and build quality
    const compatibilityResult = TestScoringMatrix.evaluateCompatibility({
      cpu: cpuScores.business,
      gpu: gpuScores.gaming,
      ram: ramScores.business,
      sound: soundScores.gaming
    });

    const buildQualityResult = TestScoringMatrix.evaluateBuildQuality({
      cpu: cpuScores.business,
      gpu: gpuScores.gaming,
      ram: ramScores.business,
      sound: soundScores.gaming
    }, model.case?.quality || 70);

    // Calculate overall score with proper weighting
    const hasWorkstation = year >= 1987;
    const hasGpu = !!model.gpu && model.gpu !== 'Unknown';
    const rawOverall = hasWorkstation ? Math.round(
      (gamingScore * 0.25 + businessScore * 0.35 + workstationScore * 0.20 + 
       compatibilityResult.score * 0.1 + buildQualityResult.score * 0.1)
    ) : Math.round(
      (gamingScore * 0.35 + businessScore * 0.45 + 
       compatibilityResult.score * 0.1 + buildQualityResult.score * 0.1)
    );
    // No graphics chip: text-only machine — clear test penalty.
    const hasSound = !!model.sound && model.sound !== 'Unknown';
    const overallScore = Math.max(0, rawOverall - (hasGpu ? 0 : NO_GPU_TEST_PENALTY) - (hasSound ? 0 : NO_SOUND_TEST_PENALTY));

    // Generate detailed comments for each category
    const gamingComments = this.generateGamingComments(cpuScores.gaming, gpuScores.gaming, ramScores.gaming, soundScores.gaming, model);
    if (!EconomyModel.hasGamerStorage(model, year)) {
      gamingComments.push(EconomyModel.hasStorage(model)
        ? 'reviews:testReport.storage.cassetteOutdated'
        : 'reviews:testReport.storage.missing');
    }
    const businessComments = this.generateBusinessComments(cpuScores.business, gpuScores.business, ramScores.business, soundScores.business, model);
    const workstationComments = hasWorkstation ? 
      this.generateWorkstationComments(cpuScores.workstation, gpuScores.workstation, ramScores.workstation, soundScores.workstation, model) :
      ['reviews:comments.workstation.tooEarly'];

    // Calculate price values
    const gamingPriceValue = this.calculatePriceValue(model.price, 600 + (year - 1983) * 150);
    const businessPriceValue = this.calculatePriceValue(model.price, 1200 + (year - 1983) * 300);
    const workstationPriceValue = hasWorkstation ? 
      this.calculatePriceValue(model.price, 3000 + (year - 1987) * 1000) : 0;

    // Market impact calculation
    const marketImpact = this.calculateMarketImpact(overallScore);

    // Final verdict
    const finalVerdict = this.generateFinalVerdict(overallScore, gamingScore, businessScore, workstationScore);

    return {
      overallScore,
      categories: {
        gaming: {
          score: gamingScore,
          rating: TestScoringMatrix.getQualityRating(gamingScore),
          comments: gamingComments,
          priceValue: gamingPriceValue
        },
        business: {
          score: businessScore,
          rating: TestScoringMatrix.getQualityRating(businessScore),
          comments: businessComments,
          priceValue: businessPriceValue
        },
        workstation: {
          score: workstationScore,
          rating: hasWorkstation ? TestScoringMatrix.getQualityRating(workstationScore) : 'notApplicable',
          comments: workstationComments,
          priceValue: workstationPriceValue
        }
      },
      compatibility: {
        score: compatibilityResult.score,
        rating: TestScoringMatrix.getQualityRating(compatibilityResult.score),
        bottlenecks: compatibilityResult.bottlenecks,
        synergies: compatibilityResult.synergies
      },
      buildQuality: {
        score: buildQualityResult.score,
        rating: buildQualityResult.rating,
        components: buildQualityResult.components,
        caseMatch: this.evaluateCaseMatch(model)
      },
      marketImpact,
      finalVerdict
    };
  }

  private static generateGamingComments(cpu: any, gpu: any, ram: any, sound: any, model: any): string[] {
    const comments: string[] = [];
    
    if (gpu.score >= 90) {
      comments.push('reviews:comments.gaming.gfxTop');
    } else if (gpu.score >= 70) {
      comments.push('reviews:comments.gaming.gfxGood');
    } else if (gpu.score >= 50) {
      comments.push('reviews:comments.gaming.gfxFair');
    } else {
      comments.push('reviews:comments.gaming.gfxPoor');
    }

    if (sound.score >= 80) {
      comments.push('reviews:comments.gaming.soundTop');
    } else if (sound.score >= 50) {
      comments.push('reviews:comments.gaming.soundGood');
    } else {
      comments.push('reviews:comments.gaming.soundPoor');
    }

    if (cpu.score >= 80) {
      comments.push('reviews:comments.gaming.cpuGood');
    } else if (cpu.score < 50) {
      comments.push('reviews:comments.gaming.cpuPoor');
    }

    const hasColorMonitor = model.accessories?.includes('RGB Monitor') || 
                           model.accessories?.includes('VGA Monitor');
    if (hasColorMonitor) {
      comments.push('reviews:comments.gaming.colour');
    } else {
      comments.push('reviews:comments.gaming.noColour');
    }

    return comments;
  }

  private static generateBusinessComments(cpu: any, gpu: any, ram: any, sound: any, model: any): string[] {
    const comments: string[] = [];
    
    if (cpu.score >= 90) {
      comments.push('reviews:comments.business.cpuTop');
    } else if (cpu.score >= 70) {
      comments.push('reviews:comments.business.cpuGood');
    } else if (cpu.score >= 50) {
      comments.push('reviews:comments.business.cpuFair');
    } else {
      comments.push('reviews:comments.business.cpuPoor');
    }

    if (ram.score >= 85) {
      comments.push('reviews:comments.business.ramTop');
    } else if (ram.score >= 60) {
      comments.push('reviews:comments.business.ramGood');
    } else {
      comments.push('reviews:comments.business.ramPoor');
    }

    const hasStorage = model.accessories?.some((acc: string) => 
      acc.includes('Diskette') || acc.includes('Festplatte')
    );
    if (hasStorage) {
      const hasHDD = model.accessories?.some((acc: string) => acc.includes('Festplatte'));
      if (hasHDD) {
        comments.push('reviews:comments.business.hardDisk');
      } else {
        comments.push('reviews:comments.business.floppy');
      }
    } else {
      comments.push('reviews:comments.business.noDrive');
    }

    if (model.case?.type === 'office' && model.case.quality >= 80) {
      comments.push('reviews:comments.business.caseFits');
    } else if (model.case?.type === 'gamer') {
      comments.push('reviews:comments.business.caseGamer');
    }

    return comments;
  }

  private static generateWorkstationComments(cpu: any, gpu: any, ram: any, sound: any, model: any): string[] {
    const comments: string[] = [];
    
    if (cpu.score >= 90) {
      comments.push('reviews:comments.workstation.cpuTop');
    } else if (cpu.score >= 70) {
      comments.push('reviews:comments.workstation.cpuGood');
    } else if (cpu.score >= 50) {
      comments.push('reviews:comments.workstation.cpuFair');
    } else {
      comments.push('reviews:comments.workstation.cpuPoor');
    }

    if (ram.score >= 85) {
      comments.push('reviews:comments.workstation.ramTop');
    } else if (ram.score >= 60) {
      comments.push('reviews:comments.workstation.ramGood');
    } else {
      comments.push('reviews:comments.workstation.ramPoor');
    }

    const hasProfStorage = model.accessories?.some((acc: string) => 
      acc.includes('Festplatte') || acc.includes('SCSI')
    );
    if (hasProfStorage) {
      comments.push('reviews:comments.workstation.hardDisk');
    } else {
      comments.push('reviews:comments.workstation.noHardDisk');
    }

    return comments;
  }

  private static calculatePriceValue(actualPrice: number, expectedPrice: number): number {
    return Math.max(0, Math.min(100, 
      100 - Math.abs(actualPrice - expectedPrice) / expectedPrice * 100
    ));
  }

  private static calculateMarketImpact(overallScore: number): any {
    let reputationChange: number;
    if (overallScore >= 90) reputationChange = 8;
    else if (overallScore >= 80) reputationChange = 5;
    else if (overallScore >= 70) reputationChange = 2;
    else if (overallScore >= 60) reputationChange = 0;
    else if (overallScore >= 50) reputationChange = -2;
    else reputationChange = -5;

    const salesBoost = (overallScore - 70) * 0.8;

    let competitorResponse: string;
    if (overallScore >= 85) {
      competitorResponse = 'reviews:competitors.strong';
    } else if (overallScore >= 70) {
      competitorResponse = 'reviews:competitors.moderate';
    } else {
      competitorResponse = 'reviews:competitors.weak';
    }

    let marketPosition: string;
    if (overallScore >= 90) {
      marketPosition = 'reviews:position.leader';
    } else if (overallScore >= 80) {
      marketPosition = 'reviews:position.strong';
    } else if (overallScore >= 70) {
      marketPosition = 'reviews:position.solid';
    } else if (overallScore >= 60) {
      marketPosition = 'reviews:position.niche';
    } else {
      marketPosition = 'reviews:position.hard';
    }

    return {
      reputationChange,
      expectedSalesBoost: Math.round(salesBoost),
      competitorResponse,
      marketPosition
    };
  }

  /** Zwei Sätze, die zueinander passen: nach einem Tadel nie ein Lob. */
  private static generateFinalVerdict(
    overallScore: number,
    gamingScore: number,
    businessScore: number,
    workstationScore: number,
  ): TestResult['finalVerdict'] {
    const scores = [
      { key: 'gaming', score: gamingScore },
      { key: 'business', score: businessScore },
      { key: 'workstation', score: workstationScore },
    ];
    const best = scores.reduce((a, b) => (b.score > a.score ? b : a));
    const balanced =
      overallScore >= 70 &&
      Math.abs(gamingScore - businessScore) < 10 &&
      gamingScore >= 65 &&
      businessScore >= 65;
    const verdict = (lead: string, tail: string) => [`reviews:verdict.lead.${lead}`, `reviews:verdict.${tail}`];

    if (overallScore >= 90) return verdict('exceptional', balanced ? 'tail.allIdeal' : `tail.${best.key}`);
    if (overallScore >= 80) return verdict('veryGood', balanced ? 'tail.allStrong' : `tail.${best.key}`);
    if (overallScore >= 70) return verdict('solid', balanced ? 'tail.allSolid' : `best.${best.key}`);
    if (overallScore >= 60) return verdict('basic', best.score >= 65 ? `best.${best.key}` : 'tail.nothing');
    // Vor 1987 gibt es keine Workstations, also auch keine Enttäuschung darüber.
    const weakest = scores.filter(s => s.score > 0 || s.key !== 'workstation').reduce((a, b) => (b.score < a.score ? b : a));
    return verdict('weak', `worst.${weakest.key}`);
  }

  private static evaluateCaseMatch(model: any): boolean {
    if (!model.case) return true;
    
    const cpuTier = this.getCPUTier(model.cpu);
    const gpuTier = this.getGPUTier(model.gpu);
    
    if (model.case.type === 'gamer') {
      return gpuTier >= 3 || model.sound !== 'PC Speaker';
    } else if (model.case.type === 'office') {
      return cpuTier >= 3 || model.accessories?.some((acc: string) => 
        acc.includes('Diskette') || acc.includes('Festplatte')
      );
    }
    
    return true;
  }

  private static getCPUTier(cpu: string): number {
    const tiers = {
      'MOS 6502': 1, 'Zilog Z80': 2, 'Intel 8086': 3,
      'Motorola 68000': 4, 'Intel 80286': 5, 'Intel 80386': 6, 'Intel 80486': 7
    };
    return tiers[cpu as keyof typeof tiers] || 1;
  }

  private static getGPUTier(gpu: string): number {
    const tiers = {
      'MOS VIC': 1, 'TI TMS9918': 2, 'Atari GTIA': 3,
      'Commodore VIC-II': 4, 'VGA Graphics': 5, 'Super VGA': 6
    };
    return tiers[gpu as keyof typeof tiers] || 1;
  }
}