import { NewsContentGenerator } from "@/services/NewsContentGenerator";
import { HardwareAvailabilityService } from "@/services/HardwareAvailabilityService";

export interface NewsEvent {
  id: string;
  quarter: number;
  year: number;
  category: 'tech' | 'market' | 'world' | 'competitor';
  headline: string;
  content: string;
  impact?: {
    marketGrowth?: number;
    demandShift?: Array<{ segment: string; change: number }>;
    priceChange?: number;
  };
}

/** Die Texte stehen unter news:static.<id>. */
export const NEWS_EVENTS: Omit<NewsEvent, 'headline' | 'content'>[] = [
  // 1983 - Enhanced with complete sentences (12-24 words)
  {
    id: '1983q1_world1',
    quarter: 1,
    year: 1983,
    category: 'world'
  },
  {
    id: '1983q1_tech1',
    quarter: 1,
    year: 1983,
    category: 'tech',
    impact: { marketGrowth: 0.15 }
  },
  {
    id: '1983q2_competitor1',
    quarter: 2,
    year: 1983,
    category: 'competitor'
  },
  {
    id: '1983q3_market1',
    quarter: 3,
    year: 1983,
    category: 'market',
    impact: { demandShift: [{ segment: 'home', change: 0.2 }] }
  },
  {
    id: '1983q4_world2',
    quarter: 4,
    year: 1983,
    category: 'world'
  },

  // 1984
  {
    id: '1984q1_tech2',
    quarter: 1,
    year: 1984,
    category: 'tech',
    impact: { marketGrowth: 0.25, demandShift: [{ segment: 'business', change: 0.15 }] }
  },
  {
    id: '1984q1_world3',
    quarter: 1,
    year: 1984,
    category: 'world'
  },
  {
    id: '1984q2_competitor2',
    quarter: 2,
    year: 1984,
    category: 'competitor',
    impact: { demandShift: [{ segment: 'home', change: 0.1 }] }
  },
  {
    id: '1984q3_market2',
    quarter: 3,
    year: 1984,
    category: 'market',
    impact: { priceChange: -0.2 }
  },
  {
    id: '1984q4_world4',
    quarter: 4,
    year: 1984,
    category: 'world'
  },

  // 1985
  {
    id: '1985q1_tech3',
    quarter: 1,
    year: 1985,
    category: 'tech',
    impact: { demandShift: [{ segment: 'business', change: 0.2 }] }
  },
  {
    id: '1985q2_competitor3',
    quarter: 2,
    year: 1985,
    category: 'competitor'
  },
  {
    id: '1985q3_world5',
    quarter: 3,
    year: 1985,
    category: 'world'
  },
  {
    id: '1985q4_market3',
    quarter: 4,
    year: 1985,
    category: 'market',
    impact: { marketGrowth: 0.1 }
  },

  // 1986
  {
    id: '1986q1_world6',
    quarter: 1,
    year: 1986,
    category: 'world'
  },
  {
    id: '1986q2_tech4',
    quarter: 2,
    year: 1986,
    category: 'tech',
    impact: { marketGrowth: 0.15 }
  },
  {
    id: '1986q3_competitor4',
    quarter: 3,
    year: 1986,
    category: 'competitor'
  },
  {
    id: '1986q4_world7',
    quarter: 4,
    year: 1986,
    category: 'world'
  },

  // Ankündigung der Regel aus ParadigmEvents (GUI_YEAR)
  {
    id: '1988q2_gui',
    quarter: 2,
    year: 1988,
    category: 'tech'
  }
];

const usedNewsEvents = new Set<string>();

export const getNewsForQuarter = (quarter: number, year: number): NewsEvent[] => {
  // Filtere Events für das spezifische Quartal
  let quarterNews = NEWS_EVENTS.filter(event => {
    // Regular news matching quarter/year
    const isRegularNews = event.quarter === quarter && event.year === year;
    
    // Hardware-synchronized news (check for optional effectiveQuarter field)
    const isEffectiveNews = (event as any).effectiveQuarter === quarter && event.year === year;
    
    // Announcement news (check for optional isAnnouncement field)
    const isAnnouncementNews = (event as any).isAnnouncement && event.quarter === quarter && event.year === year;
    
    // Hardware availability check for tech news (check for optional affectedHardwareTags field)
    if (event.category === 'tech' && (event as any).affectedHardwareTags && (event as any).affectedHardwareTags.length > 0) {
      try {
        const hardwareAvailable = (event as any).affectedHardwareTags.some((tag: string) => 
          HardwareAvailabilityService.isHardwareAvailable(tag, year, quarter, [])
        );
        
        // Show only if hardware is available OR it's an announcement
        if (!hardwareAvailable && !(event as any).isAnnouncement) {
          return false;
        }
      } catch (error) {
        // Fallback if service not available - show all tech news
        console.warn('HardwareAvailabilityService not available for news sync');
      }
    }
    
    return isRegularNews || isEffectiveNews || isAnnouncementNews;
  });
  
  // Entferne bereits verwendete Events
  quarterNews = quarterNews.filter(event => !usedNewsEvents.has(event.id));
  
  // Markiere Events als verwendet
  quarterNews.forEach(event => usedNewsEvents.add(event.id));
  
  // Falls keine spezifischen Events vorhanden sind, generiere intelligente Fallback-News
  if (quarterNews.length === 0) {
    const fallbackNews = NewsContentGenerator.generateFallbackNews(quarter, year);
    // Convert GeneratedNewsContent to NewsEvent format
    const convertedNews: NewsEvent[] = fallbackNews.map(news => ({
      ...news,
      quarter,
      year
    }));
    return convertedNews;
  }
  return quarterNews.map(event => ({
    ...event,
    headline: `news:static.${event.id}.headline`,
    content: `news:static.${event.id}.content`,
  }));
};
