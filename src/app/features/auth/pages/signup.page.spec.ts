import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SignupPage } from './signup.page';

describe('SignupPage', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      imports: [SignupPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }),
  );

  function setup() {
    const fixture = TestBed.createComponent(SignupPage);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const type = (id: string, value: string) => {
      const input = el.querySelector<HTMLInputElement>('#' + id)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    return { fixture, el, type, http: TestBed.inject(HttpTestingController) };
  }

  it('derives the web address from the school name', async () => {
    const { fixture, el, type } = setup();
    type('school_name', 'Green Valley School');
    await fixture.whenStable();
    expect(el.querySelector<HTMLInputElement>('#slug')!.value).toBe('green-valley-school');
  });

  it('stays on step 1 until the school step is valid', async () => {
    const { fixture, el } = setup();
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(el.textContent).toContain('Enter your school’s name.');
    expect(el.querySelector('#owner_name')).toBeNull();
  });

  it('shows "Available" after the live slug check', async () => {
    const { fixture, el, type, http } = setup();
    type('school_name', 'Green Valley');
    await new Promise((r) => setTimeout(r, 400)); // debounce (real timers: fake ones stall zoneless whenStable)
    http
      .expectOne((r) => r.url.endsWith('/public/slug-available'))
      .flush({ data: { slug: 'green-valley', available: true } });
    await fixture.whenStable();
    expect(el.querySelector('#slug-status')!.textContent).toContain('Available');
  });
});
