# Keep old classroom bookmarks out of the lesson catalogs.
class FlaskLessonRedirects < Jekyll::Generator
  safe true

  MOVED = %w[/flask /flask/api /flask/api/microblog /flask/anatomy /flask/crash-course
             /flask/crash-course-build /flask/server-anatomy /flask/jinja_ui].freeze

  def generate(site)
    site.posts.docs.each do |lesson|
      next unless MOVED.include?(lesson.url)

      redirect(site, lesson)
      next unless lesson.url == "/flask"

      lesson.data.fetch("courses").each_key { |course| redirect(site, lesson, course) }
    end
  end

  private

  def redirect(site, lesson, course = nil)
    path = "python#{lesson.url}"
    if course
      path += "/#{course}/"
      # Dev builds may still have the redirect written by an earlier split-courses.
      existing = site.posts.docs.find { |post| post.data["reader_redirect_url"] && post.url == "/#{path}" }
      if existing
        existing.data.merge!("reader_redirect_url" => lesson.url, "regenerate" => true)
        return
      end
    end

    # An HTML source name lets /python/flask.html coexist with /python/flask/api.html.
    page = Jekyll::PageWithoutAFile.new(site, site.source, path, "index.html")
    page.content = ""
    page.data = {
      "permalink" => "/#{path}", "layout" => "projects/courses/reader-redirect",
      "title" => lesson.data["title"], "reader_redirect_url" => lesson.url,
      "reader_redirect_course" => course, "search_exclude" => true, "sitemap" => false
    }
    site.pages << page
  end
end
